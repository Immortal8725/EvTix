"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button, Field, Input, Select } from "@/components/ui";

export default function ApplyPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    businessName: "",
    businessType: "individual",
    bankName: "Capitec",
    accountNumber: "",
    accountHolder: "",
    branchCode: "470010",
    contactEmail: "",
  });

  function set(k: string, v: string) {
    setForm({ ...form, [k]: v });
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <h1 className="font-display text-4xl">Organiser application</h1>
      <p className="text-paper/65">Bank details are used for 24-hour rolling payouts. Admin reviews before you can publish.</p>
      <div className="card space-y-4 p-5">
        <Field label="Brand / business name">
          <Input value={form.businessName} onChange={(e) => set("businessName", e.target.value)} />
        </Field>
        <Field label="Type">
          <Select value={form.businessType} onChange={(e) => set("businessType", e.target.value)}>
            <option value="individual">Individual</option>
            <option value="company">Company</option>
            <option value="npo">NPO</option>
          </Select>
        </Field>
        <Field label="Bank">
          <Select value={form.bankName} onChange={(e) => set("bankName", e.target.value)}>
            {["Capitec", "FNB", "Standard Bank", "Absa", "Nedbank", "TymeBank"].map((b) => (
              <option key={b}>{b}</option>
            ))}
          </Select>
        </Field>
        <Field label="Account number">
          <Input value={form.accountNumber} onChange={(e) => set("accountNumber", e.target.value)} />
        </Field>
        <Field label="Account holder">
          <Input value={form.accountHolder} onChange={(e) => set("accountHolder", e.target.value)} />
        </Field>
        <Field label="Email">
          <Input value={form.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} />
        </Field>
        <Button
          className="w-full"
          onClick={async () => {
            try {
              await api("/api/v1/organizers/apply", { method: "POST", body: JSON.stringify(form) });
              toast.success("Application in review");
              router.push("/applications");
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        >
          Submit
        </Button>
      </div>
    </div>
  );
}
