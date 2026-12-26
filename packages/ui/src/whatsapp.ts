/**
 * A link that opens WhatsApp with this message ready to send: to one person's number (+972501234567), or to a chat
 * picked there.
 */
export function whatsappLink(message: string, phone?: string): string {
  return `https://wa.me/${phone?.replace(/\D/g, '') ?? ''}?text=${encodeURIComponent(message)}`;
}
