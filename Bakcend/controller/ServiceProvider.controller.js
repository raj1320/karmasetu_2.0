const { validationResult } = require("express-validator");
const ServiceProviderModel = require("../models/ServiceProvider");
const sm = require("../models/Service");
const BlackListToken = require("../models/BlackListToken");
const { cloudinary } = require("../cloudConfig");
const fs = require("fs").promises;

module.exports.register = async function (req, res, next) {
  // console.log(req.body);

  try {
    const { firstName,lastName, email, phone, password,State,District,Local,experience ,serviceName,pricingModel, price , latitude, longitude } = req.body;

    // Check if email already registered
    const existingSP = await ServiceProviderModel.findOne({ email });
    
    if (existingSP) {
      return res.status(400).json({ error: "Email already registered!" });
    }

    // Hash password
    const hashPassword = await ServiceProviderModel.hashPassword(password);

    // Upload and process profile image
    let profileImage = { filename: "", url: "" };
    if (req.file) {
      const result = await cloudinary.uploader.upload(req.file.path, {
        folder: "service_providers",
        transformation: [
          { width: 200, height: 200, crop: "fill" },
          { quality: "auto" },
        ],
      });
      profileImage = {
        filename: req.file.originalname,
        url: result.secure_url,
      };
      await fs.unlink(req.file.path);
    }
      
    const service={
      name:serviceName,
      pricingModel,
      price
   }
    const Address={
       State,
       District,
       Local
    }
    const location = {
      latitude,
      longitude
    }
    // Create new service provider object
    const newSP = new ServiceProviderModel({
      firstName,
      lastName,
      email,
      phone,
      password: hashPassword,
      profileImage,
      location,
      experience,
      Address,
      service,
    });

    // Save to database and generate token
    const SPdb = await newSP.save();
    const foraddservice = await sm.findOneAndUpdate(
      { name: serviceName },  // Find the service by name
      { $push: { providers: SPdb._id } },  // Push the new provider's ID into the providers array
      { new: true, useFindAndModify: false }  // Return the updated document
  );
    if(foraddservice){
       foraddservice.providers.push(SPdb._id);
    }
    const token = await SPdb.generateAuthToken();
    res.cookie("token", token);

    res.status(200).json({ token, SPdb });
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: "Internal Server Error", e });
  }
};

module.exports.login = async function (req, res, next) {
  try {
    const { email, password } = req.body;

    // Check if service provider exists
    const serviceProvider = await ServiceProviderModel.findOne({ email }).select(
      "+password"
    );
    if (!serviceProvider) {
      return res.status(400).json({ error: "Invalid email or password" });
    }

    // Verify password
    const isMatch = await serviceProvider.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ error: "Invalid email or password" });
    }

    // Generate token
    const token = await serviceProvider.generateAuthToken();
    res.cookie("token", token);

    res.status(200).json({ token, serviceProvider });
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: "Internal Server Error", e });
  }
};
module.exports.prof2 = async function (req,res,next) {
  try {
    // Use req.User set by UserAuth middleware
    const serviceProvider = req.serviceProvider; // Capital 'U' matches middleware
    if (!serviceProvider) {
      return res.status(404).json({ error: "serviceProvider not found" });
    }
    res.status(200).json({ serviceProvider }); // Return as "user" (lowercase)
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: "Internal Server Error", e });
  }
}
module.exports.profile = async function (req, res, next) {
  try {
    // Fetch authenticated service provider
    const id = req.params.id;
    const sp = await ServiceProviderModel.findById(id);
    res.status(200).json({ sp });
  } catch (e) {
    console.log(e);
    res.status(500).json({ error: "Internal Server Error", e });
  }
};


module.exports.getAllServiceProviders = async function (req,res,next) {
  try{
     let serviceProviders = await ServiceProviderModel.find();
     console.log(serviceProviders);
     res.status(200).json({ serviceProviders });
     
  }catch (e) {
    console.log(e);
    res.status(500).json({ error: "Internal Server Error", e });
  }
}
module.exports.logout = async function (req, res, next) {
  try {
    const token =
      req.cookies.token || req.header("Authorization")?.replace("Bearer ", "");
    if (!token) {
      return res.status(401).json({ error: "Please login first" });
    }

    // Blacklist token and clear cookies
    await BlackListToken.create({ token });
    res.clearCookie("token");

    res
      .status(200)
      .json({ message: "Logged out successfully, token blacklisted" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

// for add new service
module.exports.addService= async(req,res,next)=>{
  const services=[
    {"name": "Mason", "icon": "FaHardHat"},
    {"name": "Plumber", "icon": "FaWrench"},
    {"name": "Electrician", "icon": "FaBolt"},
    {"name": "Carpenter", "icon": "FaHammer"},
    {"name": "Painter", "icon": "FaPaintRoller"},
    {"name": "House Cleaner", "icon": "FaBroom"},
    {"name": "Pest Control Specialist", "icon": "FaSpider"},
    {"name": "Interior Designer", "icon": "FaChair"},
    {"name": "AC Repair Technician", "icon": "FaSnowflake"},
    {"name": "Car Washer", "icon": "FaCar"},
    {"name": "Bike Mechanic", "icon": "FaMotorcycle"},
    {"name": "Car Mechanic", "icon": "FaTools"},
    {"name": "Auto Electrician", "icon": "FaCarBattery"},
    {"name": "Car Towing Service", "icon": "FaTruck"},
    {"name": "Babysitter", "icon": "FaBaby"},
    {"name": "Home Nurse", "icon": "FaUserNurse"},
    {"name": "Elderly Caregiver", "icon": "FaHandsHelping"},
    {"name": "Fitness Trainer", "icon": "FaDumbbell"},
    {"name": "Yoga Instructor", "icon": "FaPray"},
    {"name": "Massage Therapist", "icon": "FaHandHoldingHeart"},
    {"name": "Beautician", "icon": "FaSpa"},
    {"name": "Hair Stylist", "icon": "FaCut"},
    {"name": "Makeup Artist", "icon": "FaStar"},
    {"name": "Photographer", "icon": "FaCamera"},
    {"name": "Videographer", "icon": "FaVideo"},
    {"name": "Wedding Planner", "icon": "FaRing"},
    {"name": "Event Decorator", "icon": "FaGift"},
    {"name": "DJ & Sound System Provider", "icon": "FaMusic"},
    {"name": "Catering Services", "icon": "FaUtensils"},
    {"name": "Private Tutor", "icon": "FaBook"},
    {"name": "Music Teacher", "icon": "FaGuitar"},
    {"name": "Dance Instructor", "icon": "FaTheaterMasks"},
    {"name": "Language Trainer", "icon": "FaLanguage"},
    {"name": "Computer Repair Technician", "icon": "FaLaptopCode"},
    {"name": "Mobile Repair Specialist", "icon": "FaMobileAlt"},
    {"name": "CCTV Installation Technician", "icon": "FaVideo"},
    {"name": "Smart Home Installation Expert", "icon": "FaHome"},
    {"name": "Packers & Movers", "icon": "FaBoxes"},
    {"name": "Furniture Assembler", "icon": "FaCouch"},
    {"name": "Delivery Assistant", "icon": "FaTruckMoving"},
    {"name": "Legal Consultant", "icon": "FaBalanceScale"},
    {"name": "Tax Consultant", "icon": "FaFileInvoiceDollar"},
    {"name": "Financial Advisor", "icon": "FaMoneyCheckAlt"},
    {"name": "Security Guard", "icon": "FaShieldAlt"},
    {"name": "Bouncer", "icon": "FaUserShield"},
    {"name": "Cook/Chef", "icon": "FaUtensilSpoon"},
    {"name": "Pet Trainer", "icon": "FaDog"},
    {"name": "Gardener", "icon": "FaSeedling"},
    {"name": "Laundry & Ironing Services", "icon": "FaTshirt"},
    {"name": "Tailor", "icon": "FaCut"}
  ]
   const result = await sm.insertMany(services);
   if(result){
    console.log(result);
   }
   res.send(result);
};



//for geting servic
module.exports.getServices= async(req,res,next)=>{
  
 try {
   const  result = await sm.find();
   res.status(200).json({result});
 } catch (error) {
   console.error(error);
   res.status(500).json({ error: "Internal Server Error" });
 }
}
module.exports.getService= async(req,res,next)=>{
  const id = req.params.id;

  try {
    const service = await sm.findById(id).populate("providers");

    if (!service) {
      return res.status(404).json({ error: "Service not found" });
    }

    res.status(200).json({ service });
  } catch (error) {
    console.error("Error fetching service:", error.message);
    res.status(500).json({ error: "Internal Server Error" });
  }
}