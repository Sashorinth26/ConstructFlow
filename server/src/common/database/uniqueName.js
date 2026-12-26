// A name that no two records may share (D89, D91). Owner: M2.
// The database compares the names without looking at capital letters ("strength 2"), so
// this also holds when two people save at the same moment. Spaces at the start and end are
// removed before a name is saved.
export const SAME_NAME = Object.freeze({ locale: 'en', strength: 2 });

// within: a field the name is unique inside, such as the project of a site.
export function uniqueName(schema, within) {
  const fields = within ? { [within]: 1, name: 1 } : { name: 1 };
  schema.index(fields, { unique: true, collation: SAME_NAME, name: 'name_unique' });
}
