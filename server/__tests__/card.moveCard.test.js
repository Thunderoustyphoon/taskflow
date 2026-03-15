// __tests__/card.moveCard.test.js
import { describe, it, expect, beforeAll, afterAll, afterEach } from "@jest/globals";
import mongoose from "mongoose";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./helpers/db.js";
import Card from "../models/Card.js";
import Column from "../models/Column.js";
import Board from "../models/Board.js";

let board, colA, colB;

// Minimal seed: one board, two columns, three cards in colA
async function seed() {
  board = await Board.create({
    title: "Test Board",
    workspace: new mongoose.Types.ObjectId(),
    owner: new mongoose.Types.ObjectId(),
    members: [],
  });

  colA = await Column.create({ title: "Col A", board: board._id });
  colB = await Column.create({ title: "Col B", board: board._id });

  const cards = await Card.insertMany([
    { title: "Card 1", column: colA._id, board: board._id, fractionalIndex: 1000, version: 1 },
    { title: "Card 2", column: colA._id, board: board._id, fractionalIndex: 2000, version: 1 },
    { title: "Card 3", column: colA._id, board: board._id, fractionalIndex: 3000, version: 1 },
  ]);

  colA.cards = cards.map((c) => c._id);
  await colA.save();

  return cards;
}

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

describe("Card.moveCard", () => {
  it("moves a card within the same column to a new position", async () => {
    const [c1, c2, c3] = await seed();

    // Move Card 1 (index 0) to position 2 (after Card 3)
    const moved = await Card.moveCard({
      cardId: c1._id.toString(),
      sourceColumnId: colA._id.toString(),
      destColumnId: colA._id.toString(),
      destIndex: 2,
      expectedVersion: 1,
    });

    // Card should now sit after c3 (fi > 3000)
    expect(moved.fractionalIndex).toBeGreaterThan(3000);
    expect(moved.version).toBe(2);
    expect(moved.column.toString()).toBe(colA._id.toString());
  });

  it("moves a card to a different column", async () => {
    const [c1] = await seed();

    const moved = await Card.moveCard({
      cardId: c1._id.toString(),
      sourceColumnId: colA._id.toString(),
      destColumnId: colB._id.toString(),
      destIndex: 0,
      expectedVersion: 1,
    });

    expect(moved.column.toString()).toBe(colB._id.toString());
    expect(moved.version).toBe(2);

    // colA should no longer reference this card
    const updatedColA = await Column.findById(colA._id);
    expect(updatedColA.cards.map((id) => id.toString())).not.toContain(c1._id.toString());

    // colB should now contain it
    const updatedColB = await Column.findById(colB._id);
    expect(updatedColB.cards.map((id) => id.toString())).toContain(c1._id.toString());
  });

  it("inserts at the beginning of destination column (fractionalIndex < first card)", async () => {
    const [c1, c2] = await seed();

    // Move c2 to the front of colB which starts empty, then move c1 into position 0
    await Card.moveCard({
      cardId: c2._id.toString(),
      sourceColumnId: colA._id.toString(),
      destColumnId: colB._id.toString(),
      destIndex: 0,
      expectedVersion: 1,
    });

    // c2 is at fractionalIndex = 1000 in colB (empty dest, so prevIndex=0 nextIndex=2000)
    const c2updated = await Card.findById(c2._id);
    expect(c2updated.fractionalIndex).toBeGreaterThan(0);

    const moved = await Card.moveCard({
      cardId: c1._id.toString(),
      sourceColumnId: colA._id.toString(),
      destColumnId: colB._id.toString(),
      destIndex: 0, // before c2
      expectedVersion: 1,
    });

    expect(moved.fractionalIndex).toBeLessThan(c2updated.fractionalIndex);
  });

  it("throws VERSION_CONFLICT when expectedVersion does not match", async () => {
    const [c1] = await seed();

    // Simulate another user incrementing the version
    await Card.findByIdAndUpdate(c1._id, { version: 5 });

    await expect(
      Card.moveCard({
        cardId: c1._id.toString(),
        sourceColumnId: colA._id.toString(),
        destColumnId: colB._id.toString(),
        destIndex: 0,
        expectedVersion: 1, // stale
      })
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  });

  it("throws when card does not exist", async () => {
    await seed();
    const fakeId = new mongoose.Types.ObjectId().toString();

    await expect(
      Card.moveCard({
        cardId: fakeId,
        sourceColumnId: colA._id.toString(),
        destColumnId: colB._id.toString(),
        destIndex: 0,
        expectedVersion: 1,
      })
    ).rejects.toThrow("Card not found");
  });

  it("throws when destination column does not exist", async () => {
    const [c1] = await seed();
    const fakeColId = new mongoose.Types.ObjectId().toString();

    await expect(
      Card.moveCard({
        cardId: c1._id.toString(),
        sourceColumnId: colA._id.toString(),
        destColumnId: fakeColId,
        destIndex: 0,
        expectedVersion: 1,
      })
    ).rejects.toThrow("Destination column not found");
  });

  it("does not leave colA in a broken state when the move fails mid-way", async () => {
    const [c1] = await seed();
    const fakeColId = new mongoose.Types.ObjectId().toString();
    const originalCards = [...colA.cards.map((id) => id.toString())];

    await expect(
      Card.moveCard({
        cardId: c1._id.toString(),
        sourceColumnId: colA._id.toString(),
        destColumnId: fakeColId, // will fail
        destIndex: 0,
        expectedVersion: 1,
      })
    ).rejects.toThrow();

    // Transaction rolled back — colA should be unchanged
    const freshColA = await Column.findById(colA._id);
    expect(freshColA.cards.map((id) => id.toString())).toEqual(
      expect.arrayContaining(originalCards)
    );
    expect(freshColA.cards.length).toBe(originalCards.length);
  });
});
