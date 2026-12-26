// The list of records. On a phone each row becomes a card. Owner: M3.

// columns: [{ key, label, render?(row), numeric? }]. The first one opens the record, when
// onOpen is given.
export function DataTable({ caption, columns, rows, selectedId, onOpen }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left" role="table">
        <caption className="sr-only">{caption}</caption>
        <thead className="max-sm:sr-only">
          <tr role="row">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                role="columnheader"
                className={`bg-page px-3 py-2 text-sm font-semibold text-muted ${column.numeric ? 'text-right' : ''}`}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              role="row"
              className={`border-b border-line max-sm:block max-sm:py-2 ${row.id === selectedId ? 'bg-info-soft' : ''}`}
            >
              {columns.map((column, index) => {
                const value = column.render ? column.render(row) : row[column.key];
                return (
                  <td
                    key={column.key}
                    role="cell"
                    data-label={column.label}
                    className={`px-3 py-2.5 align-middle break-words max-sm:flex max-sm:justify-between max-sm:gap-4 max-sm:py-1 max-sm:before:text-sm max-sm:before:text-muted max-sm:before:content-[attr(data-label)] ${column.numeric ? 'sm:text-right' : ''}`}
                  >
                    {index === 0 && onOpen ? (
                      <button
                        type="button"
                        onClick={() => onOpen(row)}
                        className="min-h-8 text-left font-semibold text-positive underline"
                      >
                        {value}
                      </button>
                    ) : (
                      value
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
