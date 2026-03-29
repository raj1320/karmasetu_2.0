// controller/admin.controller.js
const Booking = require("../models/BookingRequest");
const User = require("../models/User");
const Payment = require("../models/Payment");
const Service = require("../models/Service");

exports.getDashboardStats = async (req, res) => {
  try {
    const totalRevenue = await Payment.aggregate([
      { $match: { status: "Completed" } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]);

    const activeUsers = await User.countDocuments();
    const pendingRequests = await Booking.countDocuments({ status: "Pending" });
    const completedRequests = await Booking.countDocuments({ status: "Completed" });
    const totalServices = await Service.countDocuments();
    const ongoingServices = await Booking.countDocuments({ status: "Ongoing" });

    const revenuePerMonth = await Payment.aggregate([
      { $match: { status: "Completed" } },
      {
        $group: {
          _id: { $month: "$createdAt" },
          revenue: { $sum: "$amount" },
        },
      },
      { $sort: { "_id": 1 } },
    ]);

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const revenueData = revenuePerMonth.map((item) => ({
      month: monthNames[item._id - 1],
      revenue: item.revenue,
    }));

    res.status(200).json({
      totalRevenue: totalRevenue[0]?.total || 0,
      activeUsers,
      pendingRequests,
      completedRequests,
      totalServices,
      ongoingServices,
      revenueData,
    });
  } catch (error) {
    console.error("Dashboard Stats Error:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

//user.jsx 
const ServiceProvider = require("../models/ServiceProvider");

exports.getAllServiceProviders = async (req, res) => {
  try {
    const providers = await ServiceProvider.find({}, {
      firstName: 1,
      lastName: 1,
      "service.name": 1,
      "Address.State": 1,
      "Address.District": 1,
      experience: 1,
      "rating.average": 1,
    });

    const formattedProviders = providers.map(p => ({
      name:` ${p.firstName} ${p.lastName || ""}`.trim(),
      community: p.service.name,
      state: p.Address.State,
      city: p.Address.District,
      experience: p.experience,
      rating: p.rating.average,
    }));

    res.status(200).json(formattedProviders);
  } catch (err) {
    console.error("Failed to fetch service providers:", err);
    res.status(500).json({ message: "Failed to fetch service providers" });
  }
};

//report
// Inside admin.controller.js

exports.getMonthlyCompletedServices = async (req, res) => {
  try {
    const pipeline = [
      {
        $match: { status: "Paid" },
      },
      {
        $group: {
          _id: { $month: "$date" }, // assuming booking has a date field
          completed: { $sum: 1 },
        },
      },
      {
        $sort: { "_id": 1 },
      },
    ];

    const results = await Booking.aggregate(pipeline);
    const months = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];

    const data = results.map(item => ({
      month: months[item._id - 1],
      completed: item.completed,
    }));

    res.json(data);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch monthly data", error });
  }
};
 
exports.getServiceTypeDistribution = async (req, res) => {
  try {
    const pipeline = [
      {
        $match: { status: "Completed" },
      },
      {
        $group: {
          _id: "$serviceType", // Assuming Booking has a serviceType field
          value: { $sum: 1 },
        },
      },
    ];

    const results = await Booking.aggregate(pipeline);
    const data = results.map(item => ({
      type: item._id,
      value: item.value,
    }));

    res.json(data);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch distribution", error });
  }
};


exports.getTopServiceProviders = async (req, res) => {
  try {
    const pipeline = [
      {
        $match: { status: "Completed" },
      },
      {
        $lookup: {
          from: "serviceproviders",
          localField: "serviceProvider",
          foreignField: "_id",
          as: "provider",
        },
      },
      {
        $unwind: "$provider",
      },
      {
        $group: {
          _id: {
            name: "$provider.name",
            serviceType: "$provider.serviceType",
          },
          completed: { $sum: 1 },
          avgRating: { $avg: "$provider.rating" },
          earnings: { $sum: "$amount" },
        },
      },
      {
        $sort: { completed: -1 },
      },
    ];

    const results = await Payment.aggregate(pipeline);
    console.log("payment");
    const formatted = {};
    results.forEach((item) => {
      const key = item._id.serviceType || "Other";
      if (!formatted[key]) formatted[key] = [];

      formatted[key].push({
        name: item._id.name,
        completed: item.completed,
        rating: item.avgRating.toFixed(1),
        earnings: `₹${item.earnings.toLocaleString()}`,
      });
    });

    res.json(formatted);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch top providers", error });
  }
};