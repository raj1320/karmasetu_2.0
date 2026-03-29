const Razorpay = require("razorpay");
const crypto = require("node:crypto");
const Booking = require("../models/BookingRequest");
const Payment = require("../models/Payment");
const ServiceProviderModel = require("../models/ServiceProvider");
const User = require("../models/User");
const { sendBookingNotifications } = require("../utility/whatsapp");
const razorpay = new Razorpay({
  key_id: "rzp_test_yRMDkhTpavxga5",
  key_secret: "E3E0SBemg9rspZR2cCp5By9D",
});

const createOrder = async (req, res) => {
  const { amount, bookingId } = req.body;

  if (!amount || !bookingId) {
    return res.status(400).json({ error: "Amount and bookingId are required" });
  }

  const options = {
    amount: amount * 100,
    currency: "INR",
    receipt: `booking_${bookingId}`,
    payment_capture: 1,
  };

  try {
    const order = await razorpay.orders.create(options);
    res.status(200).json({ ...order, bookingId });
  } catch (err) {
    console.error("Order creation error:", err);
    res.status(500).json({ error: "Failed to create order" });
  }
};

const verifyPayment = async (req, res) => {
  const { paymentResponse, bookingData } = req.body;
  console.log(`[Backend] Verifying payment:`, paymentResponse, bookingData);

  if (!paymentResponse || !bookingData) {
    console.log(`[Backend] Missing payment data`);
    return res.status(400).json({ error: "Payment response and booking data required" });
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = paymentResponse;
  const { userId, serviceProviderId, price, paymentMethod, bookingId } = bookingData;

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !bookingId) {
    console.log(`[Backend] Missing required fields`);
    return res.status(400).json({ error: "Missing required payment or booking data" });
  }

  const expectedSignature = crypto
    .createHmac("sha256", "E3E0SBemg9rspZR2cCp5By9D")
    .update(razorpay_order_id + "|" + razorpay_payment_id)
    .digest("hex");

  if (expectedSignature !== razorpay_signature) {
    console.log(`[Backend] Invalid signature`);
    return res.status(400).json({ error: "Invalid payment signature" });
  }

  try {
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      console.log(`[Backend] Booking not found: ${bookingId}`);
      return res.status(404).json({ error: "Booking not found" });
    }

    const payment = new Payment({
      user: userId,
      serviceProvider: serviceProviderId,
      booking: bookingId,
      amount: price,
      status: "Completed",
      paymentMethod: paymentMethod || "UPI",
      transactionId: razorpay_payment_id,
    });
    await payment.save();
    console.log(`[Backend] Payment saved: ${payment._id}`);

    booking.status = "Paid";
    booking.transactionId = razorpay_payment_id;
    await booking.save();
    console.log(`[Backend] Booking updated to Paid: ${bookingId}`);

    const user = await User.findById(userId);
    const serviceProvider = await ServiceProviderModel.findById(serviceProviderId);

    if (!user || !serviceProvider) {
      console.error(`[Backend] User or Service Provider not found - User: ${userId}, Provider: ${serviceProviderId}`);
    }

    const User_name = user?.name || "User";
    const ServiceProvider_name = serviceProvider?.name || "Service Provider";
    const User_Phone = user?.phone;
    const Service_Phone = serviceProvider?.phone;

    if (!global.io) {
      console.warn(`[Backend] Socket.IO not initialized`);
    } else {
      console.log(`[Backend] Emitting paymentReceived to: ${serviceProviderId}`);
      global.io.to(serviceProviderId.toString()).emit("paymentReceived", {
        bookingId,
        amount: price,
        userId,
        paymentMethod: paymentMethod || "UPI",
        transactionId: razorpay_payment_id,
      });
    }

    if (!User_Phone || !Service_Phone) {
      console.warn(`[Backend] Phone numbers missing - User: ${User_Phone}, Provider: ${Service_Phone}, skipping WhatsApp notifications`);
    } else {
      console.log(`[Backend] Sending WhatsApp payment notifications for booking: ${bookingId}`);
      const notificationResult = await sendBookingNotifications({
        whatsappClient: global.whatsappClient,
        io: global.io,
        userId: userId.toString(),
        serviceProviderId: serviceProviderId.toString(),
        bookingId,
        User_name,
        ServiceProvider_name,
        User_Phone,
        Service_Phone,
        type: "payment",
        amount: price,
      });

      if (!notificationResult.success) {
        console.error(`[Backend] Failed to send payment notifications: ${notificationResult.error}`);
      } else {
        console.log(`[Backend] WhatsApp payment notifications sent successfully for booking: ${bookingId}`);
      }
    }

    res.status(200).json({
      message: "Payment verified",
      bookingId,
      paymentId: razorpay_payment_id,
    });
  } catch (err) {
    console.error(`[Backend] verifyPayment error:`, err.message);
    res.status(500).json({ error: "Failed to process payment" });
  }
};
module.exports = { createOrder, verifyPayment };