// Ticket status workflow: which status may follow which.
// An admin may skip the workflow by sending "force": true.

const STATUS_TRANSITIONS = {
  Open: ["In Progress", "Cancelled"],
  "In Progress": ["Pending", "Resolved", "Cancelled"],
  Pending: ["In Progress", "Cancelled"],
  Resolved: ["Closed", "In Progress"], // In Progress = the ticket is reopened
  Closed: [],
  Cancelled: [],
};

const VALID_STATUSES = Object.keys(STATUS_TRANSITIONS);

function isTransitionAllowed(from, to) {
  return Object.hasOwn(STATUS_TRANSITIONS, from) && STATUS_TRANSITIONS[from].includes(to);
}

// Only admins may skip the workflow (request body: "force": true)
function canOverrideWorkflow(force, user) {
  return force === true && user?.role === "admin";
}

module.exports = {
  STATUS_TRANSITIONS,
  VALID_STATUSES,
  isTransitionAllowed,
  canOverrideWorkflow,
};
