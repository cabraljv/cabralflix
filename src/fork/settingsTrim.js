// Cabralflix: the Settings the fork offers, cut from upstream's schema (settingsSchema.js) by the lists in
// cabralflix.js: whole categories, and rows or sections by id. A row's id is its `id`, else its `key`. What is cut
// is gone from search too, since search reads the same schema. No imports but the fork's switches.
import { SETTINGS_HIDDEN_CATEGORIES, SETTINGS_HIDDEN_ROWS } from './cabralflix.js'

const rowId = (row) => row.id || row.key

export const trimSchema = (schema, hiddenCategories = SETTINGS_HIDDEN_CATEGORIES, hiddenRows = SETTINGS_HIDDEN_ROWS) =>
  schema
    .filter((cat) => hiddenCategories.indexOf(cat.id) < 0)
    .map((cat) => ({
      ...cat,
      subcategories: cat.subcategories.map((sub) => (sub.rows ? { ...sub, rows: sub.rows.filter((row) => hiddenRows.indexOf(rowId(row)) < 0) } : sub)),
    }))
