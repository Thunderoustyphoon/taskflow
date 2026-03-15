// ------------------------------------------------------------------
// Card Model — fractional indexing + optimistic version locking
// ------------------------------------------------------------------
import mongoose from "mongoose";
import logger from "../config/logger.js";

const checklistItemSchema = new mongoose.Schema(
  {
    text: { type: String, required: true },
    completed: { type: Boolean, default: false },
  },
  { _id: true }
);

const cardSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    column: { type: mongoose.Schema.Types.ObjectId, ref: "Column", required: true },
    board: { type: mongoose.Schema.Types.ObjectId, ref: "Board", required: true },
    labels: [{ name: { type: String }, color: { type: String } }],
    assignees: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    dueDate: { type: Date },
    checklist: [checklistItemSchema],
    attachments: { type: Number, default: 0, min: 0 },
    comments: { type: Number, default: 0, min: 0 },
    cover: { type: String, default: "" },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "urgent"],
      default: "medium",
    },
    fractionalIndex: { type: Number, required: true, default: 1000 },
    version: { type: Number, required: true, default: 1 },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

cardSchema.index({ column: 1, fractionalIndex: 1 });
cardSchema.index({ title: "text", description: "text" });
cardSchema.index({ board: 1 });

function precisionExhausted(prev, next) {
  const mid = (prev + next) / 2;
  return mid === prev || mid === next;
}

async function rebalanceColumn(columnId, session) {
  const Column = mongoose.model("Column");
  const col = await Column.findById(columnId)
    .populate({ path: "cards", match: { archivedAt: null }, select: "fractionalIndex", options: { sort: { fractionalIndex: 1 } } })
    .session(session);

  if (!col || col.cards.length === 0) return;

  const step = 1000;
  const updates = col.cards.map((card, i) => ({
    updateOne: {
      filter: { _id: card._id },
      update: { fractionalIndex: (i + 1) * step },
    },
  }));

  await mongoose.model("Card").bulkWrite(updates, { session });
  logger.info({ columnId, cardCount: col.cards.length }, "Fractional index rebalanced");
}

// FIX H-05: Added archivedAt: null filter to destColumn populate
cardSchema.statics.moveCard = async function ({
  cardId,
  sourceColumnId,
  destColumnId,
  destIndex,
  expectedVersion,
}) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const card = await this.findById(cardId).session(session);
    if (!card) throw new Error("Card not found");

    if (card.version !== expectedVersion) {
      throw Object.assign(new Error("Version conflict"), { code: "VERSION_CONFLICT" });
    }

    await mongoose.model("Column").findByIdAndUpdate(
      sourceColumnId,
      { $pull: { cards: cardId } },
      { session }
    );

    // FIX H-05: Only include active (non-archived) cards in fractional index calculation
    const destColumn = await mongoose
      .model("Column")
      .findById(destColumnId)
      .populate({
        path: "cards",
        match: { archivedAt: null },
        options: { sort: { fractionalIndex: 1 } },
      })
      .session(session);

    if (!destColumn) throw new Error("Destination column not found");

    const destCards = destColumn.cards.filter((c) => c._id.toString() !== cardId);
    const prevIndex = destIndex > 0 ? destCards[destIndex - 1]?.fractionalIndex ?? 0 : 0;
    const nextIndex =
      destIndex < destCards.length
        ? destCards[destIndex]?.fractionalIndex ?? prevIndex + 2000
        : prevIndex + 2000;

    if (precisionExhausted(prevIndex, nextIndex)) {
      logger.warn({ destColumnId, destIndex }, "Fractional index precision near exhaustion — rebalancing column");
      await rebalanceColumn(destColumnId, session);

      const refreshed = await mongoose
        .model("Column")
        .findById(destColumnId)
        .populate({ path: "cards", match: { archivedAt: null }, options: { sort: { fractionalIndex: 1 } } })
        .session(session);
      const refreshedCards = refreshed.cards.filter((c) => c._id.toString() !== cardId);
      const newPrev = destIndex > 0 ? refreshedCards[destIndex - 1]?.fractionalIndex ?? 0 : 0;
      const newNext =
        destIndex < refreshedCards.length
          ? refreshedCards[destIndex]?.fractionalIndex ?? newPrev + 2000
          : newPrev + 2000;
      card.fractionalIndex = (newPrev + newNext) / 2;
    } else {
      card.fractionalIndex = (prevIndex + nextIndex) / 2;
    }

    card.column = destColumnId;
    card.version += 1;
    await card.save({ session });

    await mongoose.model("Column").findByIdAndUpdate(
      destColumnId,
      { $push: { cards: { $each: [cardId], $position: destIndex } } },
      { session }
    );

    await session.commitTransaction();
    return card;
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
};

const Card = mongoose.model("Card", cardSchema);
export default Card;
