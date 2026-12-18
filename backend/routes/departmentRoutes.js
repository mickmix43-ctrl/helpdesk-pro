
const express = require("express");
const router = express.Router();

const pool = require("../config/db");
const { requireAuth } = require("../middleware/auth");

// The department list is only for signed-in users
router.use(requireAuth);

// GET /api/departments
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        department_id,
        department_name
      FROM departments
      WHERE is_active = TRUE
      ORDER BY department_name ASC
    `);

    res.json({
      success: true,
      data: result.rows,
    });

  } catch (error) {
    console.error("Department API Error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to retrieve departments",
    });
  }
});

module.exports = router;
