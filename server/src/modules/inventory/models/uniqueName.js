// No two records of a kind have the same name (D89). Owner: M2.
// The database compares the names without looking at capital letters ("strength 2"), so
// this also holds when two people save at the same moment. Spaces at the start and end are
// removed before a name is saved.
export const SAME_NAME = Object.freeze({ locale: 'en', strength: 2 });

export function uniqueName(schema) {
  schema.index({ name: 1 }, { unique: true, collation: SAME_NAME, name: 'name_unique' });
}
