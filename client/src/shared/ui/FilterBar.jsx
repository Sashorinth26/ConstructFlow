// The search box and the filters above a list. Owner: M3.
import { FormField } from './FormField.jsx';
import { SelectField } from './SelectField.jsx';

// filters: [{ name, label, options }]. values: { search, [name] }.
export function FilterBar({ searchLabel, filters = [], values, onChange }) {
  return (
    <form
      role="search"
      className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      onSubmit={(event) => event.preventDefault()}
    >
      {/* A list without a search box gives no searchLabel. */}
      {searchLabel && (
        <FormField
          label={searchLabel}
          type="search"
          maxLength={100}
          value={values.search ?? ''}
          onChange={(event) => onChange({ ...values, search: event.target.value })}
        />
      )}
      {filters.map((filter) => (
        <SelectField
          key={filter.name}
          label={filter.label}
          options={[['', 'All'], ...filter.options]}
          value={values[filter.name] ?? ''}
          onChange={(event) => onChange({ ...values, [filter.name]: event.target.value })}
        />
      ))}
    </form>
  );
}
