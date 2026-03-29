const axios = require('axios');
const User = require("../models/User");
const ServiceProvider = require("../models/ServiceProvider");

const getSuggestions = async (req, res) => {
  const { query } = req.query;

  if (!query) return res.status(400).json({ error: 'Query required' });

  try {
    const response = await axios.get('https://nominatim.openstreetmap.org/search', {
      params: {
        q: `${query}, India`, // 🟢 Append "India"
        format: 'json',
        addressdetails: 1,
        limit: 5,
        countrycodes: 'in', // 🟢 Filter to India only
      },
    });

    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch suggestions' });
  }
};


const getAddressFromId = async (req, res) => {
  const { id } = req.params;

  try {
    let latitude, longitude;
    let source = "";

    // 🔍 Try User
    const user = await User.findById(id);
    if (user && user.location?.latitude && user.location?.longitude) {
      latitude = user.location.latitude;
      longitude = user.location.longitude;
      source = "user";
    }

    // 🔁 Fallback to ServiceProvider if not user
    if (!latitude || !longitude) {
      const sp = await ServiceProvider.findById(id);
      if (sp && sp.location?.latitude && sp.location?.longitude) {
        latitude = sp.location.latitude;
        longitude = sp.location.longitude;
        source = "service_provider";
      }
    }

    if (!latitude || !longitude) {
      return res.status(404).json({ error: "ID not found or location missing" });
    }

    // 🌍 Reverse Geocoding
    const response = await axios.get("https://nominatim.openstreetmap.org/reverse", {
      params: {
        lat: latitude,
        lon: longitude,
        format: "json",
        addressdetails: 1,
      },
      headers: {
        "User-Agent": "KarmaSetuApp/1.0",
      },
    });

    const address = response.data.address;

    res.json({
      source,
      full_address: response.data.display_name,
      city: address.city || address.town || address.village || '',
      state: address.state || '',
      district: address.county || '',
      country: address.country || '',
      postcode: address.postcode || '',
    });
  } catch (error) {
    console.error("Reverse geocoding failed:", error.message);
    res.status(500).json({ error: "Failed to fetch address" });
  }
};

module.exports = { getSuggestions , getAddressFromId };
