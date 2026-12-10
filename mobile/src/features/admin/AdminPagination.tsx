import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { nihongoTheme } from '../../theme/nihongo-theme';

export const ADMIN_PAGE_SIZE = 10;

export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize = ADMIN_PAGE_SIZE,
): {
  pageItems: T[];
  safePage: number;
  totalPages: number;
} {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    pageItems: items.slice(start, start + pageSize),
    safePage,
    totalPages,
  };
}

interface AdminPaginationProps {
  page: number;
  totalItems: number;
  pageSize?: number;
  onPageChange: (nextPage: number) => void;
}

function buildPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export function AdminPagination({
  page,
  totalItems,
  pageSize = ADMIN_PAGE_SIZE,
  onPageChange,
}: AdminPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalPages <= 1) return null;

  const safePage = Math.min(Math.max(1, page), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, safePage * pageSize);
  const pageNumbers = buildPageNumbers(safePage, totalPages);

  return (
    <View style={styles.container}>
      <Text style={styles.summaryText}>
        Hiển thị {startItem}–{endItem} / {totalItems} mục · Trang {safePage}/{totalPages}
      </Text>
      <View style={styles.controlsRow}>
        <Pressable
          style={[styles.navBtn, safePage <= 1 && styles.btnDisabled]}
          disabled={safePage <= 1}
          onPress={() => onPageChange(safePage - 1)}
        >
          <Text style={[styles.navBtnText, safePage <= 1 && styles.btnTextDisabled]}>‹ Trước</Text>
        </Pressable>

        {pageNumbers.map((entry, idx) =>
          entry === 'ellipsis' ? (
            <Text key={`e-${idx}`} style={styles.ellipsisText}>
              …
            </Text>
          ) : (
            <Pressable
              key={entry}
              style={[styles.pageBtn, entry === safePage && styles.pageBtnActive]}
              onPress={() => onPageChange(entry)}
            >
              <Text style={[styles.pageBtnText, entry === safePage && styles.pageBtnTextActive]}>
                {entry}
              </Text>
            </Pressable>
          ),
        )}

        <Pressable
          style={[styles.navBtn, safePage >= totalPages && styles.btnDisabled]}
          disabled={safePage >= totalPages}
          onPress={() => onPageChange(safePage + 1)}
        >
          <Text style={[styles.navBtnText, safePage >= totalPages && styles.btnTextDisabled]}>
            Sau ›
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 12,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#EAF1EC',
  },
  summaryText: {
    fontSize: 12,
    fontWeight: '600',
    color: nihongoTheme.colors.textSecondary,
  },
  controlsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  navBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DCE7DF',
    backgroundColor: '#F7FAF8',
  },
  navBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  pageBtn: {
    minWidth: 30,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DCE7DF',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageBtnActive: {
    backgroundColor: nihongoTheme.colors.accent,
    borderColor: nihongoTheme.colors.accent,
  },
  pageBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textPrimary,
  },
  pageBtnTextActive: {
    color: '#FFFFFF',
  },
  ellipsisText: {
    fontSize: 12,
    fontWeight: '700',
    color: nihongoTheme.colors.textMuted,
    paddingHorizontal: 4,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  btnTextDisabled: {
    color: nihongoTheme.colors.textMuted,
  },
});
