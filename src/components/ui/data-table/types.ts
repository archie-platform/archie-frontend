export interface DataTableColumn<Row = never> {
  id: string;
  label: string;
  /** Always shown and not offered in the column picker. */
  fixed?: boolean;
  /** Hidden until the operator turns it on. */
  hidden?: boolean;
  /** A CSS length, or "auto" for the column that takes the space the others
   * leave. The table lays columns out at fixed widths: a column without one
   * is 10rem wide, and the first column grows unless another is "auto". */
  width?: string;
  /** Hides the column, header and cells, below this breakpoint. */
  hide?: "sm" | "md";
  class?: string;
  /** Makes the header sort the loaded rows by this value. */
  sort?: (row: Row) => string | number;
}
