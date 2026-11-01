// The yes/no questions someone can answer when they send a hint. Each is a statement about the sender, so the person who
// asked reads "We're in the same class year: Yes". Kept broad on purpose, so a few answers can't point to one person.
// Both the app and the server use this list; answers are stored by id.
export const HINT_QUESTIONS = [
  { id: "year", text: "We're in the same class year" },
  { id: "class", text: "We've been in a class together" },
  { id: "met", text: "We've met in person" },
  { id: "talked", text: "We've talked before" },
  { id: "friend", text: "We have a friend in common" },
  { id: "dorm", text: "We live in the same part of campus" },
  { id: "club", text: "I'm in a club or on a team" },
  { id: "recognize", text: "You'd probably recognize me" },
];
