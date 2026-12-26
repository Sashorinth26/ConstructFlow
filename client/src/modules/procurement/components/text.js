// How supplier values are written. Owner: M1.
import { MATERIAL_CATEGORIES } from '@constructflow/shared/src/inventory/categories.js';

export const categoryNames = (list) => list.map((name) => MATERIAL_CATEGORIES[name]).join(', ');
// "New" until a finalized evaluation gives a rating (D51). No invented number.
export const ratingText = (rating) => (rating === null ? 'New' : `${rating} of 5`);
