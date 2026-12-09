const express = require("express");
const router = express.Router();
const { getAll, getMapPoints } = require("../controllers/gnDivision.controller");

// Public — backs the citizen registration dropdown, which must work before
// the citizen has an account/token.
router.get("/", getAll);

// Public — full unpaginated point set for the GN division map view.
// Registered before "/" params are relevant since this is a static segment.
router.get("/map", getMapPoints);

module.exports = router;
