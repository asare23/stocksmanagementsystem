import { useMemo, useState } from "react";
import MasterDataPage from "../components/MasterDataPage";
import { useApi } from "../api/useApi";

const createButtonClassName =
  "inline-flex items-center justify-center rounded-lg bg-lime-300 px-4 py-2 text-sm font-semibold text-gray-950 shadow-sm transition-colors hover:bg-lime-400 focus:outline-none focus:ring-2 focus:ring-lime-300 focus:ring-offset-2";

function CatalogMetric({ label, value, note, icon, accent = false }) {
  return (
    <div className="card flex min-h-[108px] items-start justify-between p-4">
      <div className="min-w-0">
        <p className="text-xs font-medium text-gray-500">{label}</p>
        <p
          className={`mt-2 truncate text-xl font-bold ${accent ? "text-lime-700" : "text-gray-950"}`}
        >
          {value}
        </p>
        <p className="mt-1 truncate text-[11px] text-gray-400">{note}</p>
      </div>
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm ${
          accent ? "bg-lime-100 text-lime-700" : "bg-gray-100 text-gray-500"
        }`}
      >
        {icon}
      </span>
    </div>
  );
}

export default function CategoriesBrands() {
  const [tab, setTab] = useState("categories");
  const { data: categories, loading: categoriesLoading } =
    useApi("/categories");
  const { data: brands, loading: brandsLoading } = useApi("/brands");
  const { data: products } = useApi("/products", {
    params: { pageSize: 100 },
  });

  const categoryRows = categories?.data || [];
  const brandRows = brands?.data || [];
  const productRows = products?.data || [];

  const categoryUsage = useMemo(() => {
    const totals = {};
    productRows.forEach((product) => {
      const categoryName = product.category?.name || "Uncategorized";
      totals[categoryName] = (totals[categoryName] || 0) + 1;
    });
    return Object.entries(totals)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [productRows]);

  const topBrands = useMemo(() => {
    const totals = {};
    productRows.forEach((product) => {
      const brandName = product.brand?.name;
      if (!brandName) return;
      totals[brandName] = (totals[brandName] || 0) + 1;
    });
    return Object.entries(totals)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [productRows]);

  const usedCategoryCount = categoryUsage.filter(
    (item) => item.name !== "Uncategorized",
  ).length;
  const categoryCoverage = categoryRows.length
    ? Math.round((usedCategoryCount / categoryRows.length) * 100)
    : 0;
  const largestCategory = categoryUsage[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-950 text-lg text-lime-300 shadow-sm">
            ◫
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime-700">
              Product Catalog
            </p>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">
              Product Categories &amp; Brands
            </h1>
            <p className="mt-1 text-xs text-gray-500 sm:text-sm">
              Organize products by category and registered brands.
            </p>
          </div>
        </div>
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-lime-200 bg-lime-50 px-3 py-1.5 text-xs font-medium text-lime-800">
          <span className="h-2 w-2 rounded-full bg-lime-500" />
          Catalog taxonomy
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CatalogMetric
          label="Total Categories"
          value={categoriesLoading ? "—" : categoryRows.length}
          note="Organized catalog groups"
          icon="▦"
        />
        <CatalogMetric
          label="Registered Brands"
          value={brandsLoading ? "—" : brandRows.length}
          note="Available for products"
          icon="◇"
        />
        <CatalogMetric
          label="Category Coverage"
          value={`${categoryCoverage}%`}
          note={`${usedCategoryCount} categories in use`}
          icon="✓"
        />
        <CatalogMetric
          label="Largest Category"
          value={largestCategory?.name || "No products"}
          note={
            largestCategory
              ? `${largestCategory.value} linked products`
              : "Waiting for catalog activity"
          }
          icon="↗"
          accent
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-xl border border-gray-200 bg-gray-100 p-1"
          role="tablist"
          aria-label="Catalog type"
        >
          {[
            {
              id: "categories",
              label: "Categories",
              count: categoryRows.length,
            },
            { id: "brands", label: "Brands", count: brandRows.length },
          ].map((item) => {
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-500 ${
                  selected
                    ? "bg-white text-gray-950 shadow-sm"
                    : "text-gray-500 hover:text-gray-800"
                }`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    selected
                      ? "bg-lime-100 text-lime-800"
                      : "bg-gray-200 text-gray-600"
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-w-0">
          {tab === "categories" ? (
            <MasterDataPage
              title="Product Category"
              createButtonClassName={createButtonClassName}
              hideTitle
              showSearch
              searchPlaceholder="Search category name..."
              endpoint="/categories"
              columns={[
                {
                  key: "name",
                  header: "Category Name",
                  render: (row) => (
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-xs font-bold text-gray-600">
                        {(row.name || "?")
                          .split(" ")
                          .slice(0, 2)
                          .map((word) => word[0])
                          .join("")
                          .toUpperCase()}
                      </span>
                      <div>
                        <p className="font-semibold text-gray-900">
                          {row.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-gray-400">
                          Catalog category
                        </p>
                      </div>
                    </div>
                  ),
                },
                {
                  key: "parentId",
                  header: "Hierarchy",
                  render: (row) =>
                    row.parent?.name ? (
                      <div className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-lime-500" />
                        <span>{row.parent.name}</span>
                      </div>
                    ) : (
                      <span className="rounded-full bg-gray-100 px-2 py-1 text-[11px] font-semibold text-gray-600">
                        Root category
                      </span>
                    ),
                },
                {
                  key: "children",
                  header: "Subcategories",
                  render: (row) => `${row.children?.length || 0} linked`,
                },
              ]}
              fields={[
                {
                  name: "name",
                  label: "Category Name",
                  required: true,
                },
                {
                  name: "parentId",
                  label: "Parent Category",
                  type: "select",
                  options: categoryRows.map((category) => ({
                    value: category.id,
                    label: category.name,
                  })),
                },
              ]}
            />
          ) : (
            <MasterDataPage
              title="Brands"
              createButtonClassName={createButtonClassName}
              hideTitle
              showSearch
              searchPlaceholder="Search brand name..."
              endpoint="/brands"
              columns={[
                {
                  key: "name",
                  header: "Brand Name",
                  render: (row) => (
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-950 text-xs font-bold text-lime-300">
                        {(row.name || "?")
                          .split(" ")
                          .slice(0, 2)
                          .map((word) => word[0])
                          .join("")
                          .toUpperCase()}
                      </span>
                      <div>
                        <p className="font-semibold text-gray-900">
                          {row.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-gray-400">
                          Registered brand
                        </p>
                      </div>
                    </div>
                  ),
                },
              ]}
              fields={[
                {
                  name: "name",
                  label: "Brand Name",
                  required: true,
                },
              ]}
            />
          )}
        </div>

        <aside className="space-y-4">
          <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-900">
                Top Brands
              </h2>
              <span className="text-[11px] text-gray-400">By products</span>
            </div>
            <div className="mt-3 space-y-2">
              {topBrands.length ? (
                topBrands.map((brand, index) => (
                  <div
                    key={brand.name}
                    className="flex items-center gap-3 rounded-lg border border-gray-100 px-3 py-2"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-md bg-gray-100 text-[10px] font-bold text-gray-600">
                      {brand.name
                        .split(" ")
                        .slice(0, 2)
                        .map((word) => word[0])
                        .join("")
                        .toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-gray-800">
                        {brand.name}
                      </p>
                      <p className="mt-0.5 text-[10px] text-gray-400">
                        Product catalog
                      </p>
                    </div>
                    <span className="text-xs font-bold text-gray-700">
                      {brand.value}
                    </span>
                  </div>
                ))
              ) : (
                <p className="py-6 text-center text-xs text-gray-400">
                  No brand usage yet
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-lime-200 bg-lime-50 p-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 text-lime-700">◎</span>
              <div>
                <p className="text-xs font-semibold text-gray-800">
                  Catalog organization
                </p>
                <p className="mt-1 text-[11px] leading-5 text-gray-500">
                  Use category hierarchy and registered brands to keep product
                  searching consistent.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
