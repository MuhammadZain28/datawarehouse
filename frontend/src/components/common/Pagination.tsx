import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  className?: string;
}

export const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalItems,
  pageSize = 20,
  onPageChange,
  className = "",
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  if (totalItems <= pageSize && currentPage === 1) {
    return (
      <div className={`flex items-center justify-between text-xs text-text-muted px-2 py-3 ${className}`}>
        <span>Showing {totalItems === 0 ? 0 : 1} to {totalItems} of {totalItems} records</span>
      </div>
    );
  }

  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);

  // Generate page numbers with ellipsis
  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (currentPage <= 4) {
        pages.push(1, 2, 3, 4, 5, "...", totalPages);
      } else if (currentPage >= totalPages - 3) {
        pages.push(1, "...", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, "...", currentPage - 1, currentPage, currentPage + 1, "...", totalPages);
      }
    }
    return pages;
  };

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 text-xs text-text-muted px-3 py-3 border-t border-border-color bg-bg-card ${className}`}>
      <div className="font-medium">
        Showing <span className="font-semibold text-text-main">{startItem}</span> to{" "}
        <span className="font-semibold text-text-main">{endItem}</span> of{" "}
        <span className="font-semibold text-text-main">{totalItems}</span> records (20 per page)
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-border-color bg-bg-card text-text-main hover:bg-bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          title="Previous Page"
        >
          <ChevronLeft size={15} />
        </button>

        {getPageNumbers().map((page, idx) =>
          typeof page === "number" ? (
            <button
              key={idx}
              type="button"
              onClick={() => onPageChange(page)}
              className={`flex h-8 min-w-[32px] px-2 items-center justify-center rounded-md text-xs font-semibold transition-colors ${
                currentPage === page
                  ? "bg-primary text-text-inverse shadow-sm"
                  : "border border-border-color bg-bg-card text-text-main hover:bg-bg-muted"
              }`}
            >
              {page}
            </button>
          ) : (
            <span key={idx} className="px-1 text-text-muted">
              ...
            </span>
          )
        )}

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-border-color bg-bg-card text-text-main hover:bg-bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          title="Next Page"
        >
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
};

