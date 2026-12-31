import { StaffRole } from '../types/models';

export interface RolePermissions {
  label: string;
  description: string;
  canManageClients: boolean;
  canBulkDelete: boolean;
  canManageOrders: boolean;
  canUploadServicePhotos: boolean;
  canManageCatalog: boolean;
  canUpdatePrices: boolean;
  canManageBanners: boolean;
  canRegisterSales: boolean;
  canManageCourses: boolean;
  canGradeModules: boolean;
  canManageStaff: boolean;
  canImportExcel: boolean;
  canAuditLogs: boolean;
}

export const ROLE_PERMISSIONS: Record<StaffRole, RolePermissions> = {
  Administrador: {
    label: 'Administrador',
    description: 'Control total: precios, banners, auditoría, calificaciones, borrados e importación.',
    canManageClients: true,
    canBulkDelete: true,
    canManageOrders: true,
    canUploadServicePhotos: true,
    canManageCatalog: true,
    canUpdatePrices: true,
    canManageBanners: true,
    canRegisterSales: true,
    canManageCourses: true,
    canGradeModules: true,
    canManageStaff: true,
    canImportExcel: true,
    canAuditLogs: true,
  },
  Vendedor: {
    label: 'Vendedor',
    description: 'Banners promocionales, clientes, ventas, pedidos web y recepción de OT.',
    canManageClients: true,
    canBulkDelete: false,
    canManageOrders: true,
    canUploadServicePhotos: true,
    canManageCatalog: true,
    canUpdatePrices: false,
    canManageBanners: true,
    canRegisterSales: true,
    canManageCourses: false,
    canGradeModules: false,
    canManageStaff: false,
    canImportExcel: false,
    canAuditLogs: false,
  },
  Profesor: {
    label: 'Profesor',
    description: 'Cursos, módulos, evaluaciones y calificación de avance de alumnas.',
    canManageClients: false,
    canBulkDelete: false,
    canManageOrders: false,
    canUploadServicePhotos: true,
    canManageCatalog: false,
    canUpdatePrices: false,
    canManageBanners: false,
    canRegisterSales: false,
    canManageCourses: true,
    canGradeModules: true,
    canManageStaff: false,
    canImportExcel: false,
    canAuditLogs: false,
  },
  'Costurera / Técnico': {
    label: 'Costurera / Técnico',
    description: 'Actualización de OT, estado de prendas, reparaciones y evidencia fotográfica.',
    canManageClients: false,
    canBulkDelete: false,
    canManageOrders: true,
    canUploadServicePhotos: true,
    canManageCatalog: false,
    canUpdatePrices: false,
    canManageBanners: false,
    canRegisterSales: false,
    canManageCourses: false,
    canGradeModules: false,
    canManageStaff: false,
    canImportExcel: false,
    canAuditLogs: false,
  },
  Mantenimiento: {
    label: 'Mantenimiento',
    description: 'Mantención y servicio técnico de máquinas con evidencia fotográfica.',
    canManageClients: false,
    canBulkDelete: false,
    canManageOrders: true,
    canUploadServicePhotos: true,
    canManageCatalog: false,
    canUpdatePrices: false,
    canManageBanners: false,
    canRegisterSales: false,
    canManageCourses: false,
    canGradeModules: false,
    canManageStaff: false,
    canImportExcel: false,
    canAuditLogs: false,
  },
};

export function getRolePermissions(role?: StaffRole | null): RolePermissions {
  return ROLE_PERMISSIONS[role || 'Administrador'];
}
