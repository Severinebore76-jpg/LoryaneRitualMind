import { randomUUID } from "node:crypto";

export async function ensureUserIdentity(user) {
  const collection = user.constructor.collection;

  await collection.updateOne(
    {
      _id: user._id,
      $or: [
        { loryaneId: { $exists: false } },
        { loryaneId: null },
        { loryaneId: "" },
      ],
    },
    { $set: { loryaneId: randomUUID() } }
  );
  await collection.updateOne(
    {
      _id: user._id,
      $or: [{ role: { $exists: false } }, { role: null }],
    },
    { $set: { role: "user" } }
  );

  const storedIdentity = await collection.findOne(
    { _id: user._id },
    { projection: { loryaneId: 1, role: 1 } }
  );
  if (!storedIdentity?.loryaneId) {
    throw new Error("Impossible de créer l’identité Loryane.");
  }

  user.loryaneId = storedIdentity.loryaneId;
  user.role = storedIdentity.role ?? "user";
  return user;
}
