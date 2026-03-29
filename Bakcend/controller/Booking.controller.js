
const Booking = require("../models/BookingRequest");
const User = require("../models/User");
const ServiceProviderModel = require("../models/ServiceProvider");
const { sendBookingNotifications } = require("../utility/whatsapp");
const Razorpay = require("razorpay");
const crypto = require("node:crypto");
const Payment = require("../models/Payment");
const io = global.io;

// Helper to get socket ID and log missing sockets
function getSocketId(id) {
  const socketId = global.activeSockets[id];
  if (!socketId) {
    console.warn(`No active socket found for ID: ${id}`);
  }
  return socketId || null;
}

const razorpay = new Razorpay({
  key_id: "rzp_test_yRMDkhTpavxga5",
  key_secret: "E3E0SBemg9rspZR2cCp5By9D",
});

// Create a new booking
module.exports.BookMyService = async (req, res) => {
  try {
    const {
      ServiceProvider_name,
      Service_Phone,
      User_Phone,
      User_name,
      serviceProviderId,
      userId,
      
    } = req.body;
    
    if (!userId || !serviceProviderId || !User_Phone || !Service_Phone) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    // Normalize phone numbers
    let normalizedUserPhone = User_Phone;
    let normalizedServicePhone = Service_Phone;
    const cleanUserPhone = User_Phone.replace(/\D/g, "");
    const cleanServicePhone = Service_Phone.replace(/\D/g, "");
    if (cleanUserPhone.length === 10 && !User_Phone.startsWith("+")) {
      normalizedUserPhone = `+91${cleanUserPhone}`;
    }
    if (cleanServicePhone.length === 10 && !Service_Phone.startsWith("+")) {
      normalizedServicePhone = `+91${cleanServicePhone}`;
    }

    // Validate phone number format
    if (
      !normalizedUserPhone.startsWith("+91") ||
      normalizedUserPhone.replace(/\D/g, "").length !== 12
    ) {
      return res
        .status(400)
        .json({
          error:
            "User phone must be a 10-digit Indian number or +91 followed by 10 digits",
        });
    }
    if (
      !normalizedServicePhone.startsWith("+91") ||
      normalizedServicePhone.replace(/\D/g, "").length !== 12
    ) {
      return res
        .status(400)
        .json({
          error:
            "Service provider phone must be a 10-digit Indian number or +91 followed by 10 digits",
        });
    }
    //new booking created with pendin status
    const newBooking = new Booking({
      User: userId,
      serviceProvider: serviceProviderId,
      status: "Pending",
    });

    const savedBooking = await newBooking.save();

    // io emit the booking to sp and user
    const response = await Booking.findById(savedBooking._id)
      .populate("User")
      .populate("serviceProvider")
      .select(
        "status serviceDate startTime endTime price totalPrice transactionId createdAt"
      );
    const userSocketId = getSocketId(userId);
    const spSocketId = getSocketId(serviceProviderId);
    io.to(userSocketId).emit("pendingU", response);
    io.to(spSocketId).emit("pendingS", response);

    //whatsapp notification
    const notificationResult = await sendBookingNotifications({
      whatsappClient: global.whatsappClient,
      io: global.io,
      userId,
      serviceProviderId,
      bookingId: savedBooking._id,
      User_name,
      ServiceProvider_name,
      User_Phone: normalizedUserPhone,
      Service_Phone: normalizedServicePhone,
    });

    if (!notificationResult.success) {
      throw new Error(notificationResult.error);
    }

    res.status(200).json({
      message: "Booking created successfully and notifications sent",
      id: savedBooking._id,
    });
  } catch (e) {
    console.error("Booking error:", e);
    res
      .status(500)
      .json({ error: "Internal Server Error", details: e.message });
  }
};

// Update booking status to Accepted
module.exports.BookingfterAccepted = async (req, res) => {
  try {
    const Bid = req.params.Bid;

    if (!Bid) {
      return res.status(400).json({ error: "Booking ID is required" });
    }

    const updatedBooking = await Booking.findByIdAndUpdate(
      Bid,
      { status: "Accepted" },
      { new: true }
    );
    
    if (!updatedBooking) {
      return res.status(404).json({ error: "Booking not found" });
    }
    //io emitbooking to sp and user
    const response = await Booking.findById(updatedBooking._id)
      .populate("User")
      .populate("serviceProvider")
      .select(
        "status serviceDate startTime endTime price totalPrice transactionId createdAt"
      );
    const userSocketId = getSocketId(updatedBooking.User);
    const spSocketId = getSocketId(updatedBooking.serviceProvider);
    console.log("accepted" + " " + response);
    
    io.to(userSocketId).emit("pendingToAcceptU", response);
    io.to(spSocketId).emit("pendingToAcceptS", response);

    const user = await User.findById(updatedBooking.User);
    const serviceProvider = await ServiceProviderModel.findById(
      updatedBooking.serviceProvider
    );

    if (!user || !serviceProvider) {
      console.error("User or Service Provider not found in DB");
    }

    const User_name = user?.name || "User";
    const ServiceProvider_name = serviceProvider?.name || "Service Provider";
    let User_Phone = user?.phone || req.body.User_Phone;
    let Service_Phone = serviceProvider?.phone || req.body.Service_Phone;

    let normalizedUserPhone = User_Phone;
    let normalizedServicePhone = Service_Phone;
    const cleanUserPhone = User_Phone.replace(/\D/g, "");
    const cleanServicePhone = Service_Phone.replace(/\D/g, "");
    if (cleanUserPhone.length === 10 && !User_Phone.startsWith("+")) {
      normalizedUserPhone = `+91${cleanUserPhone}`;
    }
    if (cleanServicePhone.length === 10 && !Service_Phone.startsWith("+")) {
      normalizedServicePhone = `+91${cleanServicePhone}`;
    }

    if (!normalizedUserPhone || !normalizedServicePhone) {
      console.warn("Phone numbers missing, skipping notifications");
    } else if (
      !normalizedUserPhone.startsWith("+91") ||
      normalizedUserPhone.replace(/\D/g, "").length !== 12
    ) {
      console.warn("User phone invalid, skipping notifications");
    } else if (
      !normalizedServicePhone.startsWith("+91") ||
      normalizedServicePhone.replace(/\D/g, "").length !== 12
    ) {
      console.warn("Service provider phone invalid, skipping notifications");
    } else {
      const notificationResult = await sendBookingNotifications({
        whatsappClient: global.whatsappClient,
        io: global.io,
        userId: updatedBooking.User,
        serviceProviderId: updatedBooking.serviceProvider,
        bookingId: Bid,
        User_name,
        ServiceProvider_name,
        User_Phone: normalizedUserPhone,
        Service_Phone: normalizedServicePhone,
        type: "accept",
      });

      if (!notificationResult.success) {
        console.error(
          "Failed to send acceptance notifications:",
          notificationResult.error
        );
      }
    }

    res.status(200).json({
      message: "Booking accepted",
      booking: updatedBooking,
    });
  } catch (e) {
    console.error("Notification error:", e);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

// Start a booking
exports.startBooking = async (req, res) => {
  try {
    const bookingId = req.params.Bid;

    if (!bookingId) {
      return res.status(400).json({ message: "Booking ID is required" });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    if (booking.status !== "Accepted") {
      return res
        .status(400)
        .json({ message: "Booking must be accepted before starting" });
    }

    booking.startTime = new Date();
    booking.status = "Ongoing";
    const updatedBooking = await booking.save();

    //io emit booking to frontend
    const response = await Booking.findById(updatedBooking._id)
      .populate("User")
      .populate("serviceProvider")
      .select(
        "status serviceDate startTime endTime price totalPrice transactionId createdAt"
      );
    const userSocketId = getSocketId(updatedBooking.User);
    const spSocketId = getSocketId(updatedBooking.serviceProvider);
    
    io.to(userSocketId).emit("acceptToStartU", response);
    io.to(spSocketId).emit("acceptToStartS", response);

    const user = await User.findById(booking.User);
    const serviceProvider = await ServiceProviderModel.findById(
      booking.serviceProvider
    );

    if (!user || !serviceProvider) {
      console.error("User or Service Provider not found in DB");
    }

    const User_name = user?.name || "User";
    const ServiceProvider_name = serviceProvider?.name || "Service Provider";
    let User_Phone = user?.phone || req.body.User_Phone;
    let Service_Phone = serviceProvider?.phone || req.body.Service_Phone;

    let normalizedUserPhone = User_Phone;
    let normalizedServicePhone = Service_Phone;
    const cleanUserPhone = User_Phone.replace(/\D/g, "");
    const cleanServicePhone = Service_Phone.replace(/\D/g, "");
    if (cleanUserPhone.length === 10 && !User_Phone.startsWith("+")) {
      normalizedUserPhone = `+91${cleanUserPhone}`;
    }
    if (cleanServicePhone.length === 10 && !Service_Phone.startsWith("+")) {
      normalizedServicePhone = `+91${cleanServicePhone}`;
    }

    if (!normalizedUserPhone || !normalizedServicePhone) {
      console.warn("Phone numbers missing, skipping notifications");
    } else if (
      !normalizedUserPhone.startsWith("+91") ||
      normalizedUserPhone.replace(/\D/g, "").length !== 12
    ) {
      console.warn("User phone invalid, skipping notifications");
    } else if (
      !normalizedServicePhone.startsWith("+91") ||
      normalizedServicePhone.replace(/\D/g, "").length !== 12
    ) {
      console.warn("Service provider phone invalid, skipping notifications");
    } else {
      const notificationResult = await sendBookingNotifications({
        whatsappClient: global.whatsappClient,
        io: global.io,
        userId: booking.User,
        serviceProviderId: booking.serviceProvider,
        bookingId,
        User_name,
        ServiceProvider_name,
        User_Phone: normalizedUserPhone,
        Service_Phone: normalizedServicePhone,
        type: "start",
      });

      if (!notificationResult.success) {
        console.error(
          "Failed to send start notifications:",
          notificationResult.error
        );
      }
    }

    res.status(200).json({ message: "Service started", booking });
  } catch (error) {
    console.error("Error in startBooking:", error.message);
    res.status(500).json({ message: "Server error", details: error.message });
  }
};

// End a booking
module.exports.endBooking = async (req, res) => {
  try {
    const bookingId = req.params.Bid;
    console.log(`[Backend] Ending booking: ${bookingId}`);

    const booking = await Booking.findById(bookingId);
    const serviceProvider = await ServiceProviderModel.findById(
      booking.serviceProvider
    );
    if (!booking) {
      console.log(`[Backend] Booking not found: ${bookingId}`);
      return res.status(404).json({ message: "Booking not found" });
    }

    if (booking.status !== "Ongoing") {
      console.log(`[Backend] Invalid status for end: ${booking.status}`);
      return res
        .status(400)
        .json({ message: "Service must be ongoing to end it" });
    }

    booking.endTime = new Date();
    const durationInMs = booking.endTime - booking.startTime;
    const durationInMinutes = Math.ceil(durationInMs / (1000 * 60));
    const ratePerMinute = booking.price || 5;
    let total = durationInMinutes * ratePerMinute;

    booking.totalPrice = total;
    if (serviceProvider.service.pricingModel === 'Fixed') {
      total = serviceProvider.service.price;
      booking.totalPrice = serviceProvider.service.price;
    }
    booking.status = "Completed";
    
    const updatedBooking = await booking.save();
    const response = await Booking.findById(updatedBooking._id)
      .populate("User")
      .populate("serviceProvider")
      .select(
        "status serviceDate startTime endTime price totalPrice transactionId createdAt"
      );
    
    const userSocketId = getSocketId(updatedBooking.User);
    const spSocketId = getSocketId(updatedBooking.serviceProvider);
    io.to(userSocketId).emit("startToEndU", response);
    io.to(spSocketId).emit("startToEndS", response);

    console.log(`[Backend] Booking completed: ${booking._id}, Total: ${total}`);

    const user = await User.findById(booking.User);
    
    if (!user || !serviceProvider) {
      console.error(
        `[Backend] User or Service Provider not found - User: ${booking.User}, Provider: ${booking.serviceProvider}`
      );
    }

    const User_name = user?.name || "User";
    const ServiceProvider_name = serviceProvider?.name || "Service Provider";
    let User_Phone = user?.phone || req.body.User_Phone;
    let Service_Phone = serviceProvider?.phone || req.body.Service_Phone;

    let normalizedUserPhone = User_Phone;
    let normalizedServicePhone = Service_Phone;
    const cleanUserPhone = User_Phone ? User_Phone.replace(/\D/g, "") : "";
    const cleanServicePhone = Service_Phone
      ? Service_Phone.replace(/\D/g, "")
      : "";

    if (cleanUserPhone.length === 10 && !User_Phone.startsWith("+")) {
      normalizedUserPhone = `+91${cleanUserPhone}`;
    }
    if (cleanServicePhone.length === 10 && !Service_Phone.startsWith("+")) {
      normalizedServicePhone = `+91${cleanServicePhone}`;
    }

    const eventData = {
      bookingId,
      totalPrice: total,
      durationInMinutes,
      ratePerMinute,
      serviceProvider: ServiceProvider_name,
    };

    if (!global.io) {
      console.warn(
        `[Backend] Socket.IO not initialized, skipping event emission`
      );
    } else {
      console.log(
        `[Backend] Emitting bookingEnded to: ${booking.User.toString()}`,
        eventData
      );
      global.io.to(booking.User.toString()).emit("bookingEnded", eventData);
    }

    if (!normalizedUserPhone || !normalizedServicePhone) {
      console.warn(
        `[Backend] Phone numbers missing - User: ${normalizedUserPhone}, Provider: ${normalizedServicePhone}, skipping notifications`
      );
    } else if (
      !normalizedUserPhone.startsWith("+91") ||
      normalizedUserPhone.replace(/\D/g, "").length !== 12
    ) {
      console.warn(
        `[Backend] User phone invalid: ${normalizedUserPhone}, skipping notifications`
      );
    } else if (
      !normalizedServicePhone.startsWith("+91") ||
      normalizedServicePhone.replace(/\D/g, "").length !== 12
    ) {
      console.warn(
        `[Backend] Service provider phone invalid: ${normalizedServicePhone}, skipping notifications`
      );
    } else {
      console.log(
        `[Backend] Sending WhatsApp notifications for booking: ${bookingId}`
      );
      const notificationResult = await sendBookingNotifications({
        whatsappClient: global.whatsappClient,
        io: global.io,
        userId: booking.User.toString(),
        serviceProviderId: booking.serviceProvider.toString(),
        bookingId,
        User_name,
        ServiceProvider_name,
        User_Phone: normalizedUserPhone,
        Service_Phone: normalizedServicePhone,
        type: "end",
      });

      if (!notificationResult.success) {
        console.error(
          `[Backend] Failed to send end notifications: ${notificationResult.error}`
        );
      } else {
        console.log(
          `[Backend] WhatsApp notifications sent successfully for booking: ${bookingId}`
        );
      }
    }

    const responseData = {
      message: "Service completed",
      durationInMinutes,
      ratePerMinute,
      totalPrice: total,
      booking,
    };
    res.status(200).json({ response: responseData });
  } catch (error) {
    console.error(`[Backend] endBooking error: ${error.message}`);
    res.status(500).json({ message: "Server error" });
  }
};

// Fetch bookings for a service provider
module.exports.getBookingFromServereForServiceProvider = async (req, res) => {
  try {
    const id = req.params.id;
    if (id) {
      const response = await Booking.find({ serviceProvider: id })
        .populate("User")
        .populate("serviceProvider")
        .select(
          "status serviceDate startTime endTime price totalPrice transactionId createdAt"
        )
        .sort();  // Sorting by startTime in ascending order (use -1 for descending)
      
      console.log(response);
      if (response) {
        res.status(200).json({ response });
      }
    }
  } catch (e) {
    console.error("Notification error:", e);
    res.status(500).json({ error: "Internal Server Error" });
  }
};


// Fetch bookings for a user
module.exports.getBookingFromServereForUser = async (req, res) => {
  try {
    const id = req.params.id;
    if (id) {
      const response = await Booking.find({ User: id })
        .populate("User", "fullname profileImage")
        .populate("serviceProvider")
        .select(
          "status serviceDate startTime endTime price totalPrice transactionId createdAt"
        );
      console.log(response);
      if (response) {
        res.status(200).json({ response });
      }
    }
  } catch (e) {
    console.error("Notification error:", e);
    res.status(500).json({ error: "Internal Server Error" });
  }
};