import { Course, Sale, WorkOrder } from '../types/models';
import { formatCLP, formatDateCL, normalizeDateInput, normalizePhone } from './formatters';

export type WhatsAppTemplateType = 'recepcion' | 'lista' | 'recordatorio';

export function buildWhatsAppUrl(phoneRaw: string, message: string): {
  url: string | null;
  phoneNormalized: string;
  valid: boolean;
  error?: string;
} {
  const res = normalizePhone(phoneRaw);
  if (!res.valid || !res.normalized) {
    return {
      url: null,
      phoneNormalized: res.normalized,
      valid: false,
      error: res.error || 'Corregir teléfono',
    };
  }
  const encoded = encodeURIComponent(message);
  return {
    url: `https://api.whatsapp.com/send?phone=${res.normalized}&text=${encoded}`,
    phoneNormalized: res.normalized,
    valid: true,
  };
}

export function generateOrderMessage(order: WorkOrder, template: WhatsAppTemplateType): string {
  const firstName = (order.clientName || 'cliente').trim().split(/\s+/)[0];
  const validDueDate = normalizeDateInput(order.dueDate);
  const dueLine = validDueDate ? `\nFecha comprometida: ${formatDateCL(validDueDate)}` : '';

  if (template === 'recepcion') {
    const lines = order.items.map((item) => {
      const priceLabel = item.isQuotePending
        ? 'Por cotizar'
        : formatCLP(item.subtotal);
      const detail = item.description.trim() ? ` (${item.description.trim()})` : '';
      return `• ${item.quantity}x ${item.garmentType} — ${item.serviceType}${detail}: ${priceLabel}`;
    });
    const quoteNote = order.hasUnquoted
      ? '\n*Los ítems "Por cotizar" serán confirmados contigo antes de ejecutar.'
      : '';
    const totalLine = order.hasUnquoted && order.totalAmount === 0
      ? 'Total: Por cotizar'
      : `Total: ${formatCLP(order.totalAmount)}${order.hasUnquoted ? ' (+ por cotizar)' : ''}`;
    const balanceLine = order.hasUnquoted && order.totalAmount === 0
      ? ''
      : `\nSaldo pendiente: ${formatCLP(Math.max(0, order.balance))}`;

    return `Hola ${firstName} 💛 Gracias por confiar en BASTA LU (Cuando la reparación toma sentido).

Registramos tu orden ${order.code}:
${lines.join('\n')}${quoteNote}

${totalLine}
Abono: ${formatCLP(order.deposit)}${balanceLine}${dueLine}

Te avisaremos por este medio apenas tus prendas estén listas ✨`;
  }

  if (template === 'lista') {
    const balanceText =
      order.balance > 0
        ? `Saldo pendiente: ${formatCLP(order.balance)}.`
        : 'Tu orden se encuentra completamente pagada.';
    const readyCount = order.readyGarments > 0 ? order.readyGarments : order.totalGarments;
    return `Hola ${firstName} 💛 ¡Buenas noticias desde BASTA LU!

Tu orden ${order.code} ya está lista para retiro (${readyCount} de ${order.totalGarments} prenda(s)/trabajo(s) listos).
${balanceText}

Cuando quieras puedes coordinar tu retiro. ¡Te esperamos!`;
  }

  // recordatorio
  const balanceText =
    order.balance > 0
      ? `Saldo pendiente al retirar: ${formatCLP(order.balance)}.`
      : 'Sin saldo pendiente.';
  return `Hola ${firstName} 💛 Te escribimos desde BASTA LU para recordarte que tu orden ${order.code} sigue disponible para retiro en el taller.

Prendas/trabajos: ${order.totalGarments}
${balanceText}

Avísanos qué día te acomoda pasar. ¡Gracias por elegir reparar!`;
}

export function generateCourseMessage(
  studentName: string,
  course: Course,
  amountPaid: number,
  totalFee: number,
  selectedModules?: string
): string {
  const firstName = (studentName || 'hola').trim().split(/\s+/)[0];
  const balance = Math.max(0, totalFee - amountPaid);
  const moduleLine = selectedModules?.trim()
    ? `\nMódulo(s): ${selectedModules.trim()}`
    : '';
  return `Hola ${firstName} 💛 ¡Tu cupo en BASTA LU está registrado!

Curso: ${course.title} (${course.code})${moduleLine}
Horario: ${course.schedule || 'Por confirmar'}
Valor: ${formatCLP(totalFee)}
Pagado / Abono: ${formatCLP(amountPaid)}
Saldo pendiente: ${formatCLP(balance)}

¡Nos vemos en el taller para coser juntos!`;
}

export function generateSaleMessage(sale: Sale): string {
  const firstName = (sale.clientName || 'cliente').trim().split(/\s+/)[0];
  return `Hola ${firstName} 💛 Gracias por tu compra en BASTA LU.

Comprobante: ${sale.code}
Detalle: ${sale.quantity}x ${sale.productName} (${sale.line})
Total: ${formatCLP(sale.totalAmount)}
Forma de pago: ${sale.paymentMethod}

¡Gracias por apoyar la costura consciente y el reciclaje textil!`;
}
