"use client";

import {
  ColumnDef,
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  flexRender,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_text,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { ArrowUpDown, ChevronDown, MoreHorizontal } from "lucide-react";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const sample: Payment[] = [
  {
    id: "m5gr84i9",
    amount: 316,
    status: "success",
    email: "ken99@yahoo.com",
  },
  {
    id: "3u1reuv4",
    amount: 242,
    status: "success",
    email: "Abe45@gmail.com",
  },
  {
    id: "derv1ws0",
    amount: 837,
    status: "processing",
    email: "Monserrat44@gmail.com",
  },
  {
    id: "5kma53ae",
    amount: 874,
    status: "success",
    email: "Silas22@gmail.com",
  },
  {
    id: "bhqecj4p",
    amount: 721,
    status: "failed",
    email: "carmella@hotmail.com",
  },
  { id: "p6nr70kt", amount: 125, status: "pending", email: "maya@example.com" },
  { id: "q7fv28bm", amount: 204, status: "processing", email: "ari@example.com" },
  { id: "r8sc41wh", amount: 460, status: "success", email: "devon@example.com" },
];

export type Payment = {
  id: string;
  amount: number;
  status: "pending" | "processing" | "success" | "failed";
  email: string;
};

function PaymentActions({ payment }: { payment: Payment }) {
  const [copy, setCopy] = React.useState<"idle" | "pending" | "success" | "error">("idle");

  async function copyId() {
    setCopy("pending");
    try {
      await navigator.clipboard.writeText(payment.id);
      setCopy("success");
    } catch {
      setCopy("error");
    }
  }

  return (
    <div>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="noShadow"
              size="icon"
              className="size-8"
              aria-disabled={copy === "pending" || undefined}
              aria-busy={copy === "pending" || undefined}
            />
          }
        >
          <span className="sr-only">
            Open menu for payment {payment.id} from {payment.email}
          </span>
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Actions</DropdownMenuLabel>
            <DropdownMenuItem onClick={copyId}>Copy payment ID</DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <output className="mt-1 block w-40 whitespace-normal text-xs" aria-live="polite">
        {copy === "pending"
          ? "Copying ID…"
          : copy === "success"
            ? "Copied payment ID."
            : copy === "error"
              ? `Copy failed. Payment ID: ${payment.id}`
              : null}
      </output>
    </div>
  );
}

const features = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic, text: sortFn_text },
});

export const columns: ColumnDef<typeof features, Payment>[] = [
  {
    id: "select",
    header: ({ table }) => (
      <Checkbox
        disabled={!table.getRowModel().rows.length}
        checked={table.getIsAllPageRowsSelected()}
        indeterminate={!table.getIsAllPageRowsSelected() && table.getIsSomePageRowsSelected()}
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(value)}
        aria-label="Select all"
        aria-description="Select all rows on the current page"
        className="size-8"
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
        aria-label={`Select row for payment ${row.original.id} from ${row.original.email}`}
        className="size-8"
      />
    ),
    enableSorting: false,
    enableHiding: false,
  },
  {
    accessorKey: "status",
    sortFn: "text",
    header: "Status",
    cell: ({ row }) => <div className="capitalize">{row.getValue("status")}</div>,
  },
  {
    accessorKey: "email",
    enableHiding: false,
    filterFn: "includesString",
    sortFn: "alphanumeric",
    header: ({ column }) => {
      return (
        <Button
          variant="noShadow"
          size="sm"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        >
          Email
          <ArrowUpDown />
        </Button>
      );
    },
    cell: ({ row }) => <div className="lowercase">{row.getValue("email")}</div>,
  },
  {
    accessorKey: "amount",
    sortFn: "basic",
    header: () => <div className="text-end">Amount</div>,
    cell: ({ row }) => {
      const amount = parseFloat(row.getValue("amount"));

      const formatted = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
      }).format(amount);

      return <div className="text-end font-base">{formatted}</div>;
    },
  },
  {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    enableHiding: false,
    cell: ({ row }) => <PaymentActions payment={row.original} />,
  },
];

export default function DataTableDemo({ data }: { data?: Payment[] }) {
  const searchField = React.useRef<HTMLInputElement>(null);
  const table = useTable({
    features,
    data: data ?? sample,
    columns,
    getRowId: (payment) => payment.id,
    initialState: data === undefined ? { pagination: { pageIndex: 0, pageSize: 5 } } : undefined,
  });

  const selected = table.getSelectedRowModel().rows.length;
  const filteredSelected = table.getFilteredSelectedRowModel().rows.length;
  return (
    <div className="w-full font-base text-foreground">
      <div className="flex flex-col items-stretch gap-3 py-4 sm:flex-row sm:items-center">
        <Input
          ref={searchField}
          placeholder="Filter emails..."
          aria-label="Filter email records"
          value={(table.getColumn("email")?.getFilterValue() as string) ?? ""}
          onChange={(event) => table.getColumn("email")?.setFilterValue(event.target.value)}
          className="max-w-sm"
        />
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="noShadow" className="self-start sm:ms-auto sm:self-auto" />}
          >
            Columns <ChevronDown />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {table
              .getAllColumns()
              .filter((column) => column.getCanHide())
              .map((column) => {
                return (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    className="capitalize"
                    checked={column.getIsVisible()}
                    onCheckedChange={(value) => column.toggleVisibility(!!value)}
                  >
                    {column.id}
                  </DropdownMenuCheckboxItem>
                );
              })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div>
        <Table containerProps={{ role: "region", "aria-label": "Payment records" }}>
          <TableCaption className="sr-only">Payments</TableCaption>
          <TableHeader className="font-heading">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow className="bg-secondary-background text-foreground" key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const sort = header.column.getIsSorted();
                  return (
                    <TableHead
                      className="text-foreground"
                      key={header.id}
                      scope="col"
                      aria-sort={
                        sort === "asc" ? "ascending" : sort === "desc" ? "descending" : undefined
                      }
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  className="bg-secondary-background text-foreground data-[state=selected]:bg-main data-[state=selected]:text-main-foreground"
                  key={row.id}
                  data-state={row.getIsSelected() && "selected"}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell className="px-4 py-3" key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={table.getVisibleLeafColumns().length}
                  className="h-24 text-center"
                >
                  <span role="status">No results.</span>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex flex-col items-start gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2 text-sm">
          <output>
            {filteredSelected} of {table.getFilteredRowModel().rows.length} row(s) selected.
            {selected > filteredSelected &&
              ` ${selected - filteredSelected} more selected outside this filter.`}
          </output>
          <Button
            size="sm"
            variant="ghost"
            disabled={!selected}
            onClick={() => {
              table.resetRowSelection();
              searchField.current?.focus();
            }}
          >
            Clear selection
          </Button>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-sm" aria-live="polite">
            Page {table.getPageCount() ? table.state.pagination.pageIndex + 1 : 0} of{" "}
            {table.getPageCount()}
          </span>
          <Button
            variant="noShadow"
            size="sm"
            onClick={() => table.previousPage()}
            focusableWhenDisabled
            className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
            disabled={!table.getCanPreviousPage()}
          >
            Previous
          </Button>
          <Button
            variant="noShadow"
            size="sm"
            onClick={() => table.nextPage()}
            focusableWhenDisabled
            className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
            disabled={!table.getCanNextPage()}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
