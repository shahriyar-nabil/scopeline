import { Document, Font, Page, pdf, StyleSheet, Text, View } from "@react-pdf/renderer";
import { moneyIn } from "./money";
import { lineTotal, quoteNumber, quoteTotals } from "./quotes";
import { invoiceNumber } from "./work";
import type { Business, InvoiceDocument, QuoteDocument } from "./public";

const s = StyleSheet.create({
  page: { fontFamily: "Noto", fontSize: 10, color: "#121b2b", padding: 48, paddingBottom: 64, lineHeight: 1.45 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  muted: { color: "#58657a" },
  bold: { fontWeight: 600 },
  line: { flexDirection: "row", borderBottomWidth: 1, borderColor: "#dfe4ec", paddingVertical: 8 },
  item: { flex: 1, paddingRight: 12 },
  number: { width: 80, textAlign: "right" },
  footer: { position: "absolute", bottom: 28, left: 48, right: 48, flexDirection: "row", justifyContent: "space-between", color: "#58657a", fontSize: 8 },
});
const date = (d: string) => new Date(`${d}T00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

type Content = Pick<QuoteDocument, "customer" | "company" | "email" | "currency" | "tax_name" | "tax_rate" | "items" | "notes">;
type Heading = { title: string; number: string; dates: [label: string, date: string | null][] };

/** `fonts` is the address or folder that holds the font files. */
export const quoteDocument = (quote: QuoteDocument, from: Business, fonts: string) =>
  layOut({ title: "Proposal", number: quoteNumber(quote.number), dates: [["Issued", quote.issued], ["Valid until", quote.valid_until]] }, quote, from, fonts);

export const invoiceDocument = (invoice: InvoiceDocument, from: Business, fonts: string) =>
  layOut({ title: "Invoice", number: invoiceNumber(invoice.number), dates: [["Issued", invoice.issued], ["Pay by", invoice.due], ["Paid", invoice.paid_on]] }, invoice, from, fonts);

/** Lays out a proposal or invoice on A4 pages. */
function layOut({ title, number, dates }: Heading, quote: Content, from: Business, fonts: string) {
  Font.register({ family: "Noto", fonts: [{ src: `${fonts}/NotoSans_400Regular.ttf` }, { src: `${fonts}/NotoSans_600SemiBold.ttf`, fontWeight: 600 }] });
  Font.registerHyphenationCallback((word) => [word]);
  const { exact } = moneyIn(quote.currency);
  const totals = quoteTotals(quote);
  return (
    <Document title={`${title} ${number}`} author={from.business_name}>
      <Page size="A4" style={s.page}>
        <View style={s.row}>
          <View style={{ maxWidth: 260 }}>
            <Text style={[s.bold, { fontSize: 15, lineHeight: 1.45, marginBottom: 4 }]}>{from.business_name}</Text>
            {[from.address, from.email, from.phone, from.tax_number && `${quote.tax_name} number ${from.tax_number}`].filter(Boolean).map((t, i) => <Text key={i} style={s.muted}>{t}</Text>)}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={[s.bold, { fontSize: 20, lineHeight: 1.45, color: "#0b6b63" }]}>{title}</Text><Text style={s.bold}>{number}</Text>
          </View>
        </View>
        <View style={[s.row, { marginTop: 32, marginBottom: 28 }]}>
          <View style={{ maxWidth: 260 }}><Text style={s.muted}>Prepared for</Text><Text style={s.bold}>{quote.customer}</Text>{[quote.company, quote.email].filter(Boolean).map((t, i) => <Text key={i}>{t}</Text>)}</View>
          <View style={{ alignItems: "flex-end" }}>{dates.map(([label, d]) => d && <Text key={label}><Text style={s.muted}>{label} </Text>{date(d)}</Text>)}</View>
        </View>
        <View style={[s.line, s.muted, { borderColor: "#121b2b" }]} fixed><Text style={s.item}>Description</Text><Text style={s.number}>Quantity</Text><Text style={s.number}>Price each</Text><Text style={s.number}>Amount</Text></View>
        {quote.items.map((item, i) => (
          <View key={i} style={s.line} wrap={false}><Text style={s.item}>{item.description}</Text><Text style={s.number}>{item.quantity}</Text><Text style={s.number}>{exact(item.price)}</Text><Text style={s.number}>{exact(lineTotal(item))}</Text></View>
        ))}
        <View style={{ alignSelf: "flex-end", width: 220, marginTop: 14 }} wrap={false}>
          <View style={s.row}><Text style={s.muted}>Subtotal</Text><Text>{exact(totals.net)}</Text></View>
          {totals.tax > 0 && <View style={[s.row, { marginTop: 4 }]}><Text style={s.muted}>{quote.tax_name} at {Number(quote.tax_rate)}%</Text><Text>{exact(totals.tax)}</Text></View>}
          <View style={[s.row, s.bold, { fontSize: 13, lineHeight: 1.45, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderColor: "#121b2b" }]}><Text>Total</Text><Text>{exact(totals.gross)}</Text></View>
        </View>
        {quote.notes && <View style={{ marginTop: 28 }}><Text style={s.bold}>Notes</Text><Text>{quote.notes}</Text></View>}
        <View style={s.footer} fixed><Text>{number}</Text><Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} /></View>
      </Page>
    </Document>
  );
}

/** Builds the PDF in the browser and saves it as a file. */
async function download(file: ReturnType<typeof layOut>, name: string) {
  const url = URL.createObjectURL(await pdf(file).toBlob());
  Object.assign(document.createElement("a"), { href: url, download: `${name}.pdf` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
const webFonts = () => `${location.origin}/fonts`;
export const downloadQuote = (quote: QuoteDocument, from: Business) => download(quoteDocument(quote, from, webFonts()), quoteNumber(quote.number));
export const downloadInvoice = (invoice: InvoiceDocument, from: Business) => download(invoiceDocument(invoice, from, webFonts()), invoiceNumber(invoice.number));
