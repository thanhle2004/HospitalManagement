"use client";

import { useState } from "react";
import { useT } from "@/i18n/provider";
import { Input } from "./input";

export function normalizeSearch(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

export function useTableFilter<T>(
  items: T[] = [],
  searchText: (item: T) => string,
  sortName: (item: T) => string,
  placeholder: string,
  sortLabel: string,
  initialOrder = "asc",
  searchLabel = placeholder,
  initialSearch = "",
) {
  const { common } = useT();
  const [search, setSearch] = useState(initialSearch);
  const [order, setOrder] = useState(initialOrder);
  const query = normalizeSearch(search.trim());
  const rows = items
    .filter((item) => normalizeSearch(searchText(item)).includes(query));
  if (order) {
    const collator = new Intl.Collator("vi", { numeric: true });
    rows.sort((a, b) => collator.compare(sortName(a), sortName(b)) * (order === "asc" ? 1 : -1));
  }

  const controls = (
    <div className="flex flex-wrap items-center gap-2 p-3">
      <Input type="search" className="min-w-0 flex-[1_1_14rem] sm:max-w-md"
        aria-label={searchLabel} placeholder={placeholder} value={search}
        onChange={(event) => setSearch(event.target.value)} />
      <select aria-label={sortLabel} title={sortLabel} value={order}
        onChange={(event) => setOrder(event.target.value)}
        className="h-10 rounded-md border border-slate-300 bg-white px-2 text-sm">
        {!initialOrder && <option value="">{common.defaultOrder}</option>}
        <option value="asc">A → Z</option>
        <option value="desc">Z → A</option>
      </select>
      <span className="ml-auto text-sm tabular-nums text-slate-500" aria-live="polite">
        {rows.length} / {items.length}
      </span>
    </div>
  );
  return { rows, controls, search, key: `${order}:${query}` };
}
