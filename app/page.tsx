"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  pdf,
} from "@react-pdf/renderer";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Calculator,
  Copy,
  Download,
  FileText,
  FolderKanban,
  Plus,
  Save,
  Settings2,
  Users,
} from "lucide-react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabase";

const CURRENCIES = ["LKR", "USD", "EUR", "GBP", "AED", "INR", "CAD", "AUD"] as const;
const QUOTE_STATUSES = ["Draft", "Sent", "Accepted", "Paid", "Cancelled"] as const;
const SHOOT_STATUSES = ["Inquiry", "Booked", "Completed", "Invoiced", "Paid"] as const;
const DOC_TYPES = ["Quote", "Invoice"] as const;
const defaultLineItems = [
  "Day Fee",
  "Gear Rental",
  "Transport",
  "Assistant",
  "Studio/Location",
  "Retouching",
  "Licensing",
  "Prints/Albums",
  "Misc Costs",
].map((name) => ({ name, amount: 0 }));

const pricingSchema = z.object({
  clientId: z.string().optional(),
  shootId: z.string().optional(),
  documentType: z.enum(DOC_TYPES),
  documentStatus: z.enum(QUOTE_STATUSES),
  currency: z.enum(CURRENCIES),
  marginType: z.enum(["percentage", "fixed"]),
  marginValue: z.preprocess(
    (value) => (typeof value === "number" && Number.isNaN(value) ? 0 : value),
    z.number().min(0),
  ),
  businessContact: z.string().min(1, "Contact info is required"),
  paymentTerms: z.string().min(1, "Payment terms are required"),
  bankDetails: z.string().min(1, "Bank details are required"),
  lineItems: z
    .array(
      z.object({
        name: z.string().min(1, "Item name is required"),
        amount: z.number().min(0),
      }),
    )
    .min(1),
});

type PricingValues = z.infer<typeof pricingSchema>;

type Client = {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  social_handle: string;
  address: string;
};

type Shoot = {
  id: string;
  client_id: string | null;
  shoot_name: string;
  shoot_date: string | null;
  location: string;
  status: (typeof SHOOT_STATUSES)[number];
  notes: string;
};

type Invoice = {
  id: string;
  client_id: string | null;
  shoot_id: string | null;
  document_type: (typeof DOC_TYPES)[number];
  status: (typeof QUOTE_STATUSES)[number];
  currency: (typeof CURRENCIES)[number];
  total_amount: number;
};

const pdfStyles = StyleSheet.create({
  page: { padding: 24, fontSize: 11, color: "#111" },
  title: { fontSize: 20, marginBottom: 8 },
  subtitle: { marginBottom: 12, color: "#555" },
  section: { marginBottom: 10 },
  row: { display: "flex", flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  tableHeader: { fontSize: 12, marginBottom: 6, marginTop: 8 },
  total: { marginTop: 10, fontSize: 12 },
});

function QuoteDocument({
  values,
  baseCost,
  profit,
  total,
}: {
  values: PricingValues;
  baseCost: number;
  profit: number;
  total: number;
}) {
  return (
    <Document>
      <Page size="A4" style={pdfStyles.page}>
        <Text style={pdfStyles.title}>{values.documentType}</Text>
        <Text style={pdfStyles.subtitle}>{values.businessName}</Text>
        <View style={pdfStyles.section}>
          <Text>{values.businessContact}</Text>
          <Text>Payment Terms: {values.paymentTerms}</Text>
          <Text>Bank Details: {values.bankDetails}</Text>
        </View>
        <Text style={pdfStyles.tableHeader}>Line Items</Text>
        {values.lineItems.map((item, index) => (
          <View key={`${item.name}-${index}`} style={pdfStyles.row}>
            <Text>{item.name}</Text>
            <Text>
              {values.currency} {item.amount.toFixed(2)}
            </Text>
          </View>
        ))}
        <View style={pdfStyles.total}>
          <Text>
            Base Cost: {values.currency} {baseCost.toFixed(2)}
          </Text>
          <Text>
            Profit: {values.currency} {profit.toFixed(2)}
          </Text>
          <Text>
            Final Total: {values.currency} {total.toFixed(2)}
          </Text>
        </View>
      </Page>
    </Document>
  );
}

export default function Home() {
  const [activeTab, setActiveTab] = useState("Calculator");
  const [clients, setClients] = useState<Client[]>([]);
  const [shoots, setShoots] = useState<Shoot[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [message, setMessage] = useState("");

  const [newClient, setNewClient] = useState({
    name: "",
    company: "",
    email: "",
    phone: "",
    social_handle: "",
    address: "",
  });
  const [newShoot, setNewShoot] = useState({
    client_id: "",
    shoot_name: "",
    shoot_date: "",
    location: "",
    status: "Inquiry" as (typeof SHOOT_STATUSES)[number],
    notes: "",
  });

  const form = useForm<PricingValues>({
    resolver: zodResolver(pricingSchema),
    defaultValues: {
      clientId: "",
      shootId: "",
      documentType: "Quote",
      documentStatus: "Draft",
      currency: "USD",
      marginType: "percentage",
      marginValue: 20,
      businessName: "",
      logoUrl: "",
      businessContact: "",
      paymentTerms: "50% advance | 50% before delivery",
      bankDetails: "",
      lineItems: defaultLineItems,
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "lineItems",
  });

  const values = useWatch({
    control: form.control,
    defaultValue: form.getValues(),
  }) as PricingValues;
  const baseCost = useMemo(
    () => values.lineItems.reduce((total, item) => total + (Number(item.amount) || 0), 0),
    [values.lineItems],
  );
  const profit = useMemo(
    () =>
      values.marginType === "percentage"
        ? (baseCost * (Number(values.marginValue) || 0)) / 100
        : Number(values.marginValue) || 0,
    [baseCost, values.marginType, values.marginValue],
  );
  const finalTotal = baseCost + profit;

  useEffect(() => {
    const load = async () => {
      if (!supabase) {
        return;
      }

      const [{ data: clientRows }, { data: shootRows }, { data: invoiceRows }] = await Promise.all([
        supabase.from("clients").select("*").order("created_at", { ascending: false }),
        supabase.from("shoots").select("*").order("created_at", { ascending: false }),
        supabase.from("invoices").select("*").order("created_at", { ascending: false }),
      ]);

      if (clientRows) {
        setClients(clientRows as Client[]);
      }
      if (shootRows) {
        setShoots(shootRows as Shoot[]);
      }
      if (invoiceRows) {
        setInvoices(invoiceRows as Invoice[]);
      }
    };

    void load();
  }, []);

  const tabs = [
    { name: "Calculator", icon: Calculator },
    { name: "Shoots", icon: FolderKanban },
    { name: "Clients", icon: Users },
    { name: "Invoices", icon: FileText },
    { name: "Settings", icon: Settings2 },
  ];

  const handleAddClient = async () => {
    const parse = z
      .object({
        name: z.string().min(1, "Client name is required"),
        company: z.string().optional(),
        email: z.string().email().optional().or(z.literal("")),
        phone: z.string().optional(),
        social_handle: z.string().optional(),
        address: z.string().optional(),
      })
      .safeParse(newClient);

    if (!parse.success) {
      setMessage(parse.error.issues[0]?.message ?? "Invalid client data");
      return;
    }

    if (supabase) {
      const { data, error } = await supabase.from("clients").insert(parse.data).select().single();
      if (error) {
        setMessage(error.message);
        return;
      }
      setClients((prev) => [data as Client, ...prev]);
    } else {
      const localClient = { ...parse.data, id: crypto.randomUUID() } as Client;
      setClients((prev) => [localClient, ...prev]);
    }

    setNewClient({ name: "", company: "", email: "", phone: "", social_handle: "", address: "" });
    setMessage("Client saved");
  };

  const handleAddShoot = async () => {
    const payload = {
      ...newShoot,
      client_id: newShoot.client_id || null,
      shoot_date: newShoot.shoot_date || null,
    };

    if (!newShoot.shoot_name) {
      setMessage("Shoot name is required");
      return;
    }

    if (supabase) {
      const { data, error } = await supabase.from("shoots").insert(payload).select().single();
      if (error) {
        setMessage(error.message);
        return;
      }
      setShoots((prev) => [data as Shoot, ...prev]);
    } else {
      const localShoot = { ...payload, id: crypto.randomUUID() } as Shoot;
      setShoots((prev) => [localShoot, ...prev]);
    }

    setNewShoot({
      client_id: "",
      shoot_name: "",
      shoot_date: "",
      location: "",
      status: "Inquiry",
      notes: "",
    });
    setMessage("Shoot saved");
  };

  const handleSaveQuote = async (formValues: PricingValues) => {
    const invoicePayload = {
      client_id: formValues.clientId || null,
      shoot_id: formValues.shootId || null,
      document_type: formValues.documentType,
      status: formValues.documentStatus,
      currency: formValues.currency,
      base_cost: baseCost,
      profit_amount: profit,
      total_amount: finalTotal,
      margin_mode: formValues.marginType,
      margin_value: formValues.marginValue,
      business_name: formValues.businessName,
      business_contact: formValues.businessContact,
      payment_terms: formValues.paymentTerms,
      bank_details: formValues.bankDetails,
      logo_url: formValues.logoUrl || null,
    };

    let invoiceId = crypto.randomUUID();

    if (supabase) {
      const { data: invoiceRow, error: invoiceError } = await supabase
        .from("invoices")
        .insert(invoicePayload)
        .select()
        .single();
      if (invoiceError) {
        setMessage(invoiceError.message);
        return;
      }
      invoiceId = (invoiceRow as Invoice).id;

      const lineItemsPayload = formValues.lineItems.map((item) => ({
        invoice_id: invoiceId,
        item_name: item.name,
        amount: item.amount,
      }));
      const { error: lineItemError } = await supabase.from("line_items").insert(lineItemsPayload);
      if (lineItemError) {
        await supabase.from("invoices").delete().eq("id", invoiceId);
        setMessage(lineItemError.message);
        return;
      }

      setInvoices((prev) => [invoiceRow as Invoice, ...prev]);
    } else {
      setInvoices((prev) => [
        {
          id: invoiceId,
          client_id: formValues.clientId || null,
          shoot_id: formValues.shootId || null,
          document_type: formValues.documentType,
          status: formValues.documentStatus,
          currency: formValues.currency,
          total_amount: finalTotal,
        },
        ...prev,
      ]);
    }

    setMessage(`${formValues.documentType} saved ${supabase ? "to Supabase" : "locally"}`);
  };

  const handleCopySummary = async () => {
    const summary = [
      `${values.documentType} Summary`,
      `Currency: ${values.currency}`,
      ...values.lineItems.map((item) => `• ${item.name}: ${values.currency} ${item.amount.toFixed(2)}`),
      `Base Cost: ${values.currency} ${baseCost.toFixed(2)}`,
      `Profit: ${values.currency} ${profit.toFixed(2)}`,
      `Final Total: ${values.currency} ${finalTotal.toFixed(2)}`,
    ].join("\n");

    await navigator.clipboard.writeText(summary);
    setMessage("Summary copied");
  };

  const handleDownloadPdf = async () => {
    const blob = await pdf(
      <QuoteDocument values={values} baseCost={baseCost} profit={profit} total={finalTotal} />,
    ).toBlob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${values.documentType.toLowerCase()}-${Date.now()}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const clientRevenue = useMemo(() => {
    const totals = new Map<string, number>();
    invoices.forEach((invoice) => {
      if (!invoice.client_id) {
        return;
      }
      totals.set(invoice.client_id, (totals.get(invoice.client_id) || 0) + Number(invoice.total_amount || 0));
    });
    return totals;
  }, [invoices]);

  return (
    <div className="min-h-screen bg-[#0a0f0d] text-zinc-100">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 md:p-6">
        <header className="rounded-xl border border-lime-500/30 bg-zinc-950/80 p-4">
          <h1 className="text-2xl font-semibold text-lime-300">Photography Buddy</h1>
          <p className="text-sm text-zinc-400">Client Management & Quoting System</p>
        </header>

        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <Card className="h-fit">
            <CardContent className="space-y-2 p-3">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.name}
                    className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition ${
                      activeTab === tab.name ? "bg-lime-400 text-black" : "text-zinc-300 hover:bg-zinc-900"
                    }`}
                    onClick={() => setActiveTab(tab.name)}
                  >
                    <Icon className="h-4 w-4" />
                    {tab.name}
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <div className="space-y-6">
            {activeTab === "Calculator" && (
              <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
                <Card>
                  <CardHeader>
                    <CardTitle>Interactive Pricing & {values.documentType} Builder</CardTitle>
                    <CardDescription>
                      Add line items, set margins, select client/project, and generate docs instantly.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <form className="space-y-4" onSubmit={form.handleSubmit(handleSaveQuote)}>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-sm">Client</label>
                          <Select {...form.register("clientId")}>
                            <option value="">Unlinked</option>
                            {clients.map((client) => (
                              <option key={client.id} value={client.id}>
                                {client.name}
                              </option>
                            ))}
                          </Select>
                        </div>
                        <div>
                          <label className="mb-1 block text-sm">Shoot/Project</label>
                          <Select {...form.register("shootId")}>
                            <option value="">Unlinked</option>
                            {shoots.map((shoot) => (
                              <option key={shoot.id} value={shoot.id}>
                                {shoot.shoot_name}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-sm">Document Type</label>
                          <Select {...form.register("documentType")}>
                            {DOC_TYPES.map((type) => (
                              <option key={type} value={type}>
                                {type}
                              </option>
                            ))}
                          </Select>
                        </div>
                        <div>
                          <label className="mb-1 block text-sm">Status</label>
                          <Select {...form.register("documentStatus")}>
                            {QUOTE_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </Select>
                        </div>
                        <div>
                          <label className="mb-1 block text-sm">Currency</label>
                          <Select {...form.register("currency")}>
                            {CURRENCIES.map((currency) => (
                              <option key={currency} value={currency}>
                                {currency}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {fields.map((field, index) => (
                          <div key={field.id} className="grid gap-2 sm:grid-cols-[1fr_150px_auto]">
                            <Input placeholder="Expense name" {...form.register(`lineItems.${index}.name`)} />
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="0.00"
                              {...form.register(`lineItems.${index}.amount`, { valueAsNumber: true })}
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() => remove(index)}
                              disabled={fields.length <= 1}
                            >
                              Remove
                            </Button>
                          </div>
                        ))}
                        <Button type="button" variant="secondary" onClick={() => append({ name: "Custom", amount: 0 })}>
                          <Plus className="mr-1 h-4 w-4" /> Add Custom Expense
                        </Button>
                      </div>

                      <div className="rounded-lg border border-zinc-800 p-3">
                        <p className="mb-2 text-sm">Profit Margin Controls</p>
                        <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
                          <Select {...form.register("marginType")}>
                            <option value="percentage">Percentage (%)</option>
                            <option value="fixed">Fixed Amount</option>
                          </Select>
                          <Input type="number" min="0" step="0.01" {...form.register("marginValue", { valueAsNumber: true })} />
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {[20, 30, 40, 50].map((preset) => (
                            <Button
                              key={preset}
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                form.setValue("marginType", "percentage");
                                form.setValue("marginValue", preset);
                              }}
                            >
                              {preset}%
                            </Button>
                          ))}
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <Input placeholder="Business Name" {...form.register("businessName")} />
                        <Input placeholder="Logo URL (optional)" {...form.register("logoUrl")} />
                        <Input placeholder="Contact Info" {...form.register("businessContact")} />
                        <Input placeholder="Bank Details" {...form.register("bankDetails")} />
                      </div>
                      <Textarea placeholder="Payment terms" {...form.register("paymentTerms")} />

                      <div className="flex flex-wrap gap-2">
                        <Button type="submit">
                          <Save className="h-4 w-4" /> Save {values.documentType}
                        </Button>
                        <Button type="button" variant="secondary" onClick={handleCopySummary}>
                          <Copy className="h-4 w-4" /> Quick Copy
                        </Button>
                        <Button type="button" variant="outline" onClick={handleDownloadPdf}>
                          <Download className="h-4 w-4" /> Export PDF
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Real-Time Summary</CardTitle>
                    <CardDescription>Base costs, profit, and final quote in live currency totals.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center justify-between rounded-lg border border-zinc-800 p-3">
                      <span className="text-zinc-400">Base Costs</span>
                      <span>
                        {values.currency} {baseCost.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-zinc-800 p-3">
                      <span className="text-zinc-400">Profit</span>
                      <span>
                        {values.currency} {profit.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-lime-500/50 bg-lime-500/10 p-3 font-semibold">
                      <span>Final Total Quote</span>
                      <span>
                        {values.currency} {finalTotal.toFixed(2)}
                      </span>
                    </div>
                    <div className="rounded-lg border border-zinc-800 p-3 text-sm text-zinc-400">
                      Supabase Status: {supabase ? "Connected (env detected)" : "Local mode (set NEXT_PUBLIC_SUPABASE_* to persist)"}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {activeTab === "Shoots" && (
              <Card>
                <CardHeader>
                  <CardTitle>Shoots / Project Database</CardTitle>
                  <CardDescription>Track inquiry-to-paid lifecycle and budget-linked projects.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid gap-2 md:grid-cols-3">
                    <Input
                      placeholder="Shoot Name"
                      value={newShoot.shoot_name}
                      onChange={(event) => setNewShoot((prev) => ({ ...prev, shoot_name: event.target.value }))}
                    />
                    <Input
                      type="date"
                      value={newShoot.shoot_date}
                      onChange={(event) => setNewShoot((prev) => ({ ...prev, shoot_date: event.target.value }))}
                    />
                    <Input
                      placeholder="Location"
                      value={newShoot.location}
                      onChange={(event) => setNewShoot((prev) => ({ ...prev, location: event.target.value }))}
                    />
                    <Select
                      value={newShoot.client_id}
                      onChange={(event) => setNewShoot((prev) => ({ ...prev, client_id: event.target.value }))}
                    >
                      <option value="">No client</option>
                      {clients.map((client) => (
                        <option key={client.id} value={client.id}>
                          {client.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      value={newShoot.status}
                      onChange={(event) =>
                        setNewShoot((prev) => ({
                          ...prev,
                          status: event.target.value as (typeof SHOOT_STATUSES)[number],
                        }))
                      }
                    >
                      {SHOOT_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </Select>
                    <Button onClick={handleAddShoot}>Save Shoot</Button>
                  </div>
                  <Textarea
                    placeholder="Project notes"
                    value={newShoot.notes}
                    onChange={(event) => setNewShoot((prev) => ({ ...prev, notes: event.target.value }))}
                  />

                  <div className="grid gap-3 xl:grid-cols-5">
                    {SHOOT_STATUSES.map((status) => (
                      <div key={status} className="rounded-lg border border-zinc-800 p-3">
                        <h3 className="mb-3 font-medium text-lime-300">{status}</h3>
                        <div className="space-y-2">
                          {shoots
                            .filter((shoot) => shoot.status === status)
                            .map((shoot) => (
                              <div key={shoot.id} className="rounded-md border border-zinc-800 bg-zinc-900 p-2 text-sm">
                                <p className="font-medium">{shoot.shoot_name}</p>
                                <p className="text-zinc-400">{shoot.location || "No location"}</p>
                              </div>
                            ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {activeTab === "Clients" && (
              <Card>
                <CardHeader>
                  <CardTitle>Client Relationship Management</CardTitle>
                  <CardDescription>Manage profiles and review historical revenue and projects.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-2 md:grid-cols-3">
                    <Input
                      placeholder="Name"
                      value={newClient.name}
                      onChange={(event) => setNewClient((prev) => ({ ...prev, name: event.target.value }))}
                    />
                    <Input
                      placeholder="Company"
                      value={newClient.company}
                      onChange={(event) => setNewClient((prev) => ({ ...prev, company: event.target.value }))}
                    />
                    <Input
                      placeholder="Email"
                      value={newClient.email}
                      onChange={(event) => setNewClient((prev) => ({ ...prev, email: event.target.value }))}
                    />
                    <Input
                      placeholder="Phone"
                      value={newClient.phone}
                      onChange={(event) => setNewClient((prev) => ({ ...prev, phone: event.target.value }))}
                    />
                    <Input
                      placeholder="Social Handle"
                      value={newClient.social_handle}
                      onChange={(event) => setNewClient((prev) => ({ ...prev, social_handle: event.target.value }))}
                    />
                    <Button onClick={handleAddClient}>Save Client</Button>
                  </div>
                  <Textarea
                    placeholder="Address"
                    value={newClient.address}
                    onChange={(event) => setNewClient((prev) => ({ ...prev, address: event.target.value }))}
                  />

                  <div className="space-y-2">
                    {clients.map((client) => {
                      const relatedShoots = shoots.filter((shoot) => shoot.client_id === client.id).length;
                      const relatedInvoices = invoices.filter((invoice) => invoice.client_id === client.id).length;
                      return (
                        <div
                          key={client.id}
                          className="flex flex-col justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-900 p-3 md:flex-row"
                        >
                          <div>
                            <p className="font-medium">{client.name}</p>
                            <p className="text-sm text-zinc-400">{client.company || "Independent"}</p>
                          </div>
                          <div className="flex items-center gap-2 text-sm">
                            <Badge>Revenue: {clientRevenue.get(client.id)?.toFixed(2) || "0.00"}</Badge>
                            <Badge className="border-zinc-600 bg-zinc-800 text-zinc-200">Shoots: {relatedShoots}</Badge>
                            <Badge className="border-zinc-600 bg-zinc-800 text-zinc-200">Invoices: {relatedInvoices}</Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}

            {activeTab === "Invoices" && (
              <Card>
                <CardHeader>
                  <CardTitle>Quotes & Invoices</CardTitle>
                  <CardDescription>Track document statuses from Draft through Paid.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {invoices.map((invoice) => (
                    <div
                      key={invoice.id}
                      className="grid gap-2 rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-sm md:grid-cols-5"
                    >
                      <p className="font-medium">{invoice.document_type}</p>
                      <p>{invoice.currency} {Number(invoice.total_amount).toFixed(2)}</p>
                      <p>{clients.find((client) => client.id === invoice.client_id)?.name || "No client"}</p>
                      <p>{shoots.find((shoot) => shoot.id === invoice.shoot_id)?.shoot_name || "No shoot"}</p>
                      <Badge className="w-fit border-zinc-700 bg-zinc-800 text-zinc-100">{invoice.status}</Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {activeTab === "Settings" && (
              <Card>
                <CardHeader>
                  <CardTitle>Settings</CardTitle>
                  <CardDescription>
                    Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to enable cloud persistence.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-zinc-400">
                    Database schema is provided at <code>/supabase/schema.sql</code>. Run it in Supabase SQL editor, then use the
                    Calculator tab to save linked quotes/invoices.
                  </p>
                </CardContent>
              </Card>
            )}

            {message && <p className="text-sm text-lime-300">{message}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
