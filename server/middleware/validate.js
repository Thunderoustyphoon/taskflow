// ------------------------------------------------------------------
// Request Validation Middleware (Joi)
// ------------------------------------------------------------------
import Joi from "joi";

const objectId = Joi.string().hex().length(24);

export function validate(schemas) {
  return (req, res, next) => {
    const errors = [];
    for (const [key, schema] of Object.entries(schemas)) {
      const { error, value } = schema.validate(req[key], {
        abortEarly: false,
        stripUnknown: true,
        convert: true,
      });
      if (error) {
        errors.push(...error.details.map((d) => d.message));
      } else {
        req[key] = value;
      }
    }
    if (errors.length > 0) {
      return res.status(422).json({ message: "Validation failed", errors });
    }
    next();
  };
}

// ------------------------------------------------------------------
// Auth
// ------------------------------------------------------------------
export const authSchemas = {
  register: Joi.object({
    name: Joi.string().min(2).max(60).trim().required(),
    email: Joi.string().email({ tlds: { allow: false } }).lowercase().trim().required(),
    password: Joi.string().min(8).max(128).required()
      .pattern(/[A-Z]/, "uppercase letter")
      .pattern(/[0-9]/, "number")
      .messages({ "string.pattern.name": "Password must contain at least one {{#name}}" }),
  }),
  login: Joi.object({
    email: Joi.string().email({ tlds: { allow: false } }).lowercase().trim().required(),
    password: Joi.string().min(1).required(),
  }),
  verifyEmail: Joi.object({
    token: Joi.string().hex().length(64).required(),
  }),
  forgotPassword: Joi.object({
    email: Joi.string().email({ tlds: { allow: false } }).lowercase().trim().required(),
  }),
  resetPassword: Joi.object({
    token:    Joi.string().hex().length(64).required(),
    password: Joi.string().min(8).max(128).required()
      .pattern(/[A-Z]/, "uppercase letter")
      .pattern(/[0-9]/, "number")
      .messages({ "string.pattern.name": "New password must contain at least one {{#name}}" }),
  }),
};

// ------------------------------------------------------------------
// Board
// ------------------------------------------------------------------
export const boardSchemas = {
  create: Joi.object({
    title: Joi.string().min(1).max(100).trim().required(),
    background: Joi.string().uri().optional().allow(""),
    workspaceId: objectId.required(),
  }),
  // FIX NB-03: labels was missing — stripUnknown:true silently dropped it,
  // breaking board label management entirely at the API level.
  update: Joi.object({
    title: Joi.string().min(1).max(100).trim(),
    background: Joi.string().uri().optional().allow(""),
    starred: Joi.boolean(),
    labels: Joi.array().items(
      Joi.object({
        name: Joi.string().max(50).required(),
        color: Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).required(),
      })
    ).max(20),
  }).min(1),
  addMember: Joi.object({
    userId: objectId.required(),
    role: Joi.string().valid("viewer", "editor", "admin").default("editor"),
  }),
  updateMemberRole: Joi.object({
    role: Joi.string().valid("viewer", "editor", "admin").required(),
  }),
};

// ------------------------------------------------------------------
// Column
// ------------------------------------------------------------------
export const columnSchemas = {
  create: Joi.object({
    title: Joi.string().min(1).max(100).trim().required(),
    boardId: objectId.required(),
    color: Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).optional(),
  }),
  update: Joi.object({
    title: Joi.string().min(1).max(100).trim(),
    color: Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/),
    position: Joi.number().min(0),
  }).min(1),
};

// ------------------------------------------------------------------
// Card
// ------------------------------------------------------------------
const labelSchema = Joi.object({
  name: Joi.string().max(50).required(),
  color: Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).required(),
});

const checklistItemSchema = Joi.object({
  _id: Joi.string().optional(),
  text: Joi.string().min(1).max(500).required(),
  completed: Joi.boolean().default(false),
});

export const cardSchemas = {
  create: Joi.object({
    title: Joi.string().min(1).max(200).trim().required(),
    columnId: objectId.required(),
    boardId: objectId.required(),
    description: Joi.string().max(10000).optional().allow(""),
    priority: Joi.string().valid("low", "medium", "high", "urgent").optional(),
  }),
  update: Joi.object({
    title: Joi.string().min(1).max(200).trim(),
    description: Joi.string().max(10000).allow(""),
    labels: Joi.array().items(labelSchema).max(20),
    assignees: Joi.array().items(objectId).max(20),
    dueDate: Joi.date().iso().allow(null),
    checklist: Joi.array().items(checklistItemSchema).max(100),
    cover: Joi.string().uri().allow(""),
    priority: Joi.string().valid("low", "medium", "high", "urgent"),
  }).min(1),
  move: Joi.object({
    boardId: objectId.required(),
    cardId: objectId.required(),
    sourceColumnId: objectId.required(),
    destColumnId: objectId.required(),
    destIndex: Joi.number().min(0).integer().required(),
    expectedVersion: Joi.number().min(1).integer().required(),
  }),
};

// ------------------------------------------------------------------
// Comment
// ------------------------------------------------------------------
export const commentSchemas = {
  create: Joi.object({
    content: Joi.string().min(1).max(5000).trim().required(),
  }),
  update: Joi.object({
    content: Joi.string().min(1).max(5000).trim().required(),
  }),
};

// ------------------------------------------------------------------
// Workspace
// ------------------------------------------------------------------
export const workspaceSchemas = {
  create: Joi.object({
    name: Joi.string().min(1).max(80).trim().required(),
    icon: Joi.string().max(10).optional().allow(""),
  }),
  update: Joi.object({
    name: Joi.string().min(1).max(80).trim(),
    icon: Joi.string().max(10).allow(""),
  }).min(1),
  addMember: Joi.object({
    userId: objectId.required(),
  }),
};

// ------------------------------------------------------------------
// User
// ------------------------------------------------------------------
export const userSchemas = {
  updateProfile: Joi.object({
    name: Joi.string().min(2).max(60).trim(),
    bio: Joi.string().max(300).allow(""),
    color: Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/),
    avatar: Joi.string().uri().allow(""),
  }).min(1),
  changePassword: Joi.object({
    currentPassword: Joi.string().min(1).required(),
    newPassword: Joi.string().min(8).max(128).required()
      .pattern(/[A-Z]/, "uppercase letter")
      .pattern(/[0-9]/, "number")
      .messages({ "string.pattern.name": "New password must contain at least one {{#name}}" }),
  }),
};

// ------------------------------------------------------------------
// Activity
// ------------------------------------------------------------------
export const activitySchemas = {
  query: Joi.object({
    limit: Joi.number().min(1).max(200).default(50),
    cursor: Joi.string().optional(),
  }),
};
