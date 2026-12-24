/** E2 · Categoria IMPORTADA × CONFIRMADA: regra única em src/features/categories/catalog.ts. */
import { categoryText, type CategoryId } from '@/features/categories/catalog';

export function importedCategoryLabel(kind: string): string {
  return categoryText(kind as CategoryId, 'imported');
}
