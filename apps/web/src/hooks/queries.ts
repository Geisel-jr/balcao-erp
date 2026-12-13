import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { Category, Paged, Supplier } from '../lib/types';

export const useCategories = () =>
  useQuery({
    queryKey: ['categories'],
    queryFn: () => api<{ data: Category[] }>('/categories'),
    staleTime: 60_000,
  });

export const useSuppliers = (opts: { activeOnly?: boolean } = {}) =>
  useQuery({
    queryKey: ['suppliers', 'all', opts.activeOnly ?? false],
    queryFn: () =>
      api<Paged<Supplier>>(`/suppliers?pageSize=100${opts.activeOnly ? '&active=true' : ''}`),
    staleTime: 60_000,
  });
