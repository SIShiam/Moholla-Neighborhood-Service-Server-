export const EVENT_TYPES = [
  "Cleanup",
  "Plantation",
  "Donation",
  "Food Distribution",
  "Blood Drive",
  "Education",
  "Health Camp",
];

const DEFAULT_CATEGORY_IMAGES = {
  Cleanup: "https://images.unsplash.com/photo-1618477461853-cf6ed80faba5?auto=format&fit=crop&w=900&q=80",
  Plantation: "https://images.unsplash.com/photo-1576085898323-218337e3e43c?auto=format&fit=crop&w=900&q=80",
  Donation: "https://images.unsplash.com/photo-1532629345422-7515f3d16bb6?auto=format&fit=crop&w=900&q=80",
  "Food Distribution": "https://images.unsplash.com/photo-1578357078586-491adf1aa5ba?auto=format&fit=crop&w=900&q=80",
  "Blood Drive": "https://images.unsplash.com/photo-1615461066841-6116e61058f4?auto=format&fit=crop&w=900&q=80",
  Education: "https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=900&q=80",
  "Health Camp": "https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?auto=format&fit=crop&w=900&q=80",
};

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

// existingDate lets an owner edit other fields of an event without moving its date.
export function validateEvent(body = {}, { existingDate } = {}) {
  const errors = {};
  const title = String(body.title ?? "").trim();
  const description = String(body.description ?? "").trim();
  const eventType = String(body.eventType ?? "");
  let thumbnail = String(body.thumbnail ?? "").trim();
  const location = String(body.location ?? "").trim();
  const date = new Date(body.eventDate);
  const volunteersNeeded = Number.parseInt(body.volunteersNeeded ?? 20, 10);

  if (title.length < 5 || title.length > 80) errors.title = "Use 5 to 80 characters for the title.";
  if (description.length < 30 || description.length > 1000)
    errors.description = "Describe the event in 30 to 1000 characters.";
  if (!EVENT_TYPES.includes(eventType)) errors.eventType = "Pick an event type from the list.";

  if (!thumbnail) {
    thumbnail = DEFAULT_CATEGORY_IMAGES[eventType] || DEFAULT_CATEGORY_IMAGES.Donation;
  } else if (!isHttpUrl(thumbnail)) {
    errors.thumbnail = "Enter a full image link starting with http:// or https://.";
  }

  if (location.length < 3 || location.length > 100) errors.location = "Enter the place where people should meet.";

  if (Number.isNaN(date.getTime())) {
    errors.eventDate = "Choose a valid date and time.";
  } else {
    const unchanged = existingDate && date.getTime() === new Date(existingDate).getTime();
    if (date.getTime() < Date.now() - 5 * 60 * 1000 && !unchanged) {
      errors.eventDate = "The event date must be in the future.";
    }
  }

  if (Number.isNaN(volunteersNeeded) || volunteersNeeded < 1 || volunteersNeeded > 1000)
    errors.volunteersNeeded = "Enter a number of volunteers between 1 and 1000.";

  return {
    errors,
    data: { title, description, eventType, thumbnail, location, eventDate: date, volunteersNeeded },
  };
}
