const ServiceProvider = require("../models/ServiceProvider");
const Review = require("../models/review");

// Create a new review
module.exports.createReview = async (req, res) => {
  try {
    const { serviceProviderId, rating, comment } = req.body;
    console.log(req.User);

    const userId = req.User._id;
    const review = new Review({
      user: userId,
      serviceProvider: serviceProviderId,
      rating,
      comment,
    });
    await review.save();

    // Op update average rating 
    const reviews = await Review.find({ serviceProvider: serviceProviderId });
    const average = reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length;

    const updatedSP = await ServiceProvider.findByIdAndUpdate(
      serviceProviderId,
      {
        rating: {
          average: average.toFixed(1),
          totalRatings: reviews.length,
        },
      },
      { new: true }
    );

    res
      .status(201)
      .json({ message: "Review added successfully", review, updatedSP });
  } catch (error) {
    console.error("Error creating review:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

// Get all reviews for a service povider
module.exports.getReviews = async (req, res) => {
  try {
    const { serviceProviderId } = req.params;
    const reviews = await Review.find({ serviceProvider: serviceProviderId })
      .populate("user") //populate info of ucer
      .sort({ createdAt: -1 });

    res.status(200).json({ reviews });
  } catch (error) {
    console.error("Error fetching reviews:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

//delet review
module.exports.deleteReview = async (req, res) => {
  try {
    const { reviewId } = req.params;

    const review = await Review.findById(reviewId);
    if (!review) {
      return res.status(404).json({ message: "Review not found" });
    }

    // Compare ObjectId correctly
    if (!review.user.equals(req.User._id)) {
      return res
        .status(403)
        .json({ message: "Unauthorized to delete this review" });
    }

    await Review.findByIdAndDelete(reviewId);
    res.status(200).json({ message: "Review deleted successfully" });
  } catch (error) {
    console.error("Error deleting review:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
};