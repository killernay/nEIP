'use client';

import { useCallback, useState } from 'react';
import { Building2, Boxes, GitBranch, Users, Rocket, CheckCircle2, ChevronRight, ChevronLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { api, AppError } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { showToast } from '@/components/ui/toast';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface OnboardingData {
  companyName: string;
  companyType: string;
  taxId: string;
  industry: string;
  selectedModules: string[];
  companyStructure: string;
  adminName: string;
  goLiveDate: string;
}

const STEPS = [
  { key: 'company', label: 'Company Info', icon: Building2 },
  { key: 'industry', label: 'Industry Template', icon: Boxes },
  { key: 'modules', label: 'Modules', icon: Boxes },
  { key: 'structure', label: 'Structure', icon: GitBranch },
  { key: 'users', label: 'Users', icon: Users },
  { key: 'golive', label: 'Go-Live', icon: Rocket },
] as const;

const COMPANY_TYPES = [
  { code: 'limited', label: 'บริษัทจำกัด (Limited Company)' },
  { code: 'public_limited', label: 'บริษัทมหาชนจำกัด (Public Limited)' },
  { code: 'partnership', label: 'ห้างหุ้นส่วน (Partnership)' },
  { code: 'sole_proprietorship', label: 'บุคคลธรรมดา (Sole Proprietorship)' },
  { code: 'cooperative', label: 'สหกรณ์ (Cooperative)' },
  { code: 'holding', label: 'บริษัทโฮลดิ้ง (Holding)' },
] as const;

// Codes and default modules mirror the industry_templates table.
const INDUSTRIES = [
  { code: 'retail', label: 'Retail & POS', modules: ['finance', 'ar', 'ap', 'bank', 'tax', 'inventory', 'sales', 'purchasing', 'crm'] },
  { code: 'manufacturing', label: 'Manufacturing', modules: ['finance', 'ar', 'ap', 'bank', 'tax', 'inventory', 'sales', 'purchasing', 'manufacturing', 'quality', 'controlling'] },
  { code: 'food_beverage', label: 'Food & Beverage', modules: ['finance', 'ar', 'ap', 'bank', 'tax', 'inventory', 'sales', 'purchasing', 'manufacturing', 'quality', 'hr', 'payroll'] },
  { code: 'services', label: 'Professional Services', modules: ['finance', 'ar', 'ap', 'bank', 'tax', 'projects', 'hr', 'payroll', 'crm'] },
  { code: 'construction', label: 'Construction & Real Estate', modules: ['finance', 'ar', 'ap', 'bank', 'tax', 'assets', 'inventory', 'purchasing', 'projects', 'controlling'] },
  { code: 'trading', label: 'Import-Export Trading', modules: ['finance', 'ar', 'ap', 'bank', 'tax', 'inventory', 'sales', 'purchasing', 'trade', 'multicurrency'] },
  { code: 'distribution', label: 'Wholesale Distribution', modules: ['finance', 'ar', 'ap', 'bank', 'tax', 'inventory', 'sales', 'purchasing', 'crm'] },
];

// Codes mirror the module_registry table; `requires` lists every dependency.
const MODULES: { code: string; label: string; requires: string[] }[] = [
  { code: 'finance', label: 'General Ledger / Finance (required)', requires: [] },
  { code: 'ar', label: 'Accounts Receivable', requires: ['finance'] },
  { code: 'ap', label: 'Accounts Payable', requires: ['finance'] },
  { code: 'bank', label: 'Bank Reconciliation', requires: ['finance'] },
  { code: 'tax', label: 'Tax & WHT', requires: ['finance'] },
  { code: 'assets', label: 'Fixed Assets', requires: ['finance'] },
  { code: 'controlling', label: 'Controlling & Budgeting', requires: ['finance'] },
  { code: 'inventory', label: 'Inventory', requires: ['finance'] },
  { code: 'sales', label: 'Sales', requires: ['ar', 'inventory', 'finance'] },
  { code: 'purchasing', label: 'Purchasing', requires: ['ap', 'inventory', 'finance'] },
  { code: 'manufacturing', label: 'Manufacturing', requires: ['inventory', 'purchasing', 'ap', 'finance'] },
  { code: 'quality', label: 'Quality Management', requires: ['inventory', 'finance'] },
  { code: 'projects', label: 'Project Accounting', requires: ['finance'] },
  { code: 'trade', label: 'Import/Export Trade', requires: ['inventory', 'sales', 'purchasing', 'ar', 'ap', 'finance'] },
  { code: 'multicurrency', label: 'Multi-Currency', requires: ['finance'] },
  { code: 'multicompany', label: 'Multi-Company', requires: ['finance'] },
  { code: 'hr', label: 'HR', requires: [] },
  { code: 'payroll', label: 'Payroll', requires: ['hr', 'finance'] },
  { code: 'leave', label: 'Leave Management', requires: ['hr'] },
  { code: 'crm', label: 'CRM', requires: [] },
  { code: 'approvals', label: 'Approval Workflows', requires: [] },
  { code: 'ai', label: 'AI & Analytics', requires: [] },
  { code: 'documents', label: 'Document Management', requires: [] },
];

const STRUCTURES = ['Single Company', 'Multi-Company', 'Multi-Company + Consolidation'];

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function OnboardingPage(): React.JSX.Element {
  const router = useRouter();
  const userEmail = useAuthStore((s) => s.user?.email ?? '');
  const setOnboardingComplete = useAuthStore((s) => s.setOnboardingComplete);
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [data, setData] = useState<OnboardingData>({
    companyName: '', companyType: 'limited', taxId: '', industry: '', selectedModules: ['finance'],
    companyStructure: 'Single Company', adminName: '', goLiveDate: '',
  });

  const update = useCallback((patch: Partial<OnboardingData>) => {
    setData((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleModule = useCallback((mod: string) => {
    if (mod === 'finance') return; // always required
    setData((prev) => {
      if (prev.selectedModules.includes(mod)) {
        // Also remove modules that depend on the one being removed
        return {
          ...prev,
          selectedModules: prev.selectedModules.filter(
            (code) => code !== mod && !MODULES.find((m) => m.code === code)?.requires.includes(mod),
          ),
        };
      }
      const requires = MODULES.find((m) => m.code === mod)?.requires ?? [];
      return { ...prev, selectedModules: [...new Set([...prev.selectedModules, ...requires, mod])] };
    });
  }, []);

  const handleSubmit = useCallback(async () => {
    setSubmitting(true);
    try {
      await api.post('/onboarding/step/1', {
        companyName: data.companyName.trim(),
        companyType: data.companyType,
        ...(data.taxId.trim() ? { companyTaxId: data.taxId.trim() } : {}),
      });
      await api.post('/onboarding/step/2', { templateCode: data.industry });
      await api.post('/onboarding/step/3', { modules: data.selectedModules });
      await api.post('/onboarding/step/4', {
        structure: { companyStructure: data.companyStructure, goLiveDate: data.goLiveDate || null },
      });
      await api.post('/onboarding/step/5', {
        adminName: data.adminName.trim(),
        adminEmail: userEmail,
      });
      await api.post('/onboarding/step/6', { confirm: true });
      setOnboardingComplete();
      showToast.success('Setup complete! Redirecting...');
      router.push('/dashboard');
    } catch (err) {
      showToast.error(err instanceof AppError ? `Setup failed: ${err.message}` : 'Setup failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }, [data, router, setOnboardingComplete, userEmail]);

  const canContinue =
    (step !== 0 || data.companyName.trim() !== '') &&
    (step !== 1 || data.industry !== '') &&
    (step !== 4 || data.adminName.trim() !== '');

  const inputClass = 'w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]';

  return (
    <div className="min-h-screen bg-[var(--color-background)] p-4 lg:p-8">
      <div className="mx-auto max-w-3xl space-y-8">
        {/* Header */}
        <div className="text-center">
          <h1 className="text-3xl font-bold text-[var(--color-foreground)]">nEIP Setup Wizard</h1>
          <p className="mt-2 text-[var(--color-muted-foreground)]">Configure your ERP system in 6 easy steps</p>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center justify-center gap-2">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const active = i === step;
            const done = i < step;
            return (
              <div key={s.key} className="flex items-center gap-2">
                <div className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition-colors ${done ? 'border-green-500 bg-green-500 text-white' : active ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white' : 'border-[var(--color-border)] text-[var(--color-muted-foreground)]'}`}>
                  {done ? <CheckCircle2 className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                </div>
                {i < STEPS.length - 1 && (
                  <div className={`h-0.5 w-8 ${i < step ? 'bg-green-500' : 'bg-[var(--color-border)]'}`} />
                )}
              </div>
            );
          })}
        </div>
        <p className="text-center text-sm font-medium text-[var(--color-foreground)]">
          Step {step + 1}: {STEPS[step]?.label ?? ''}
        </p>

        {/* Step Content */}
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-6 shadow-sm">
          {step === 0 && (
            <div className="space-y-4">
              <label className="block text-sm font-medium text-[var(--color-foreground)]">Company Name
                <input className={inputClass} value={data.companyName} onChange={(e) => update({ companyName: e.target.value })} placeholder="บริษัท ตัวอย่าง จำกัด" />
              </label>
              <label className="block text-sm font-medium text-[var(--color-foreground)]">Company Type
                <select className={inputClass} value={data.companyType} onChange={(e) => update({ companyType: e.target.value })}>
                  {COMPANY_TYPES.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium text-[var(--color-foreground)]">Tax ID
                <input className={inputClass} value={data.taxId} onChange={(e) => update({ taxId: e.target.value })} placeholder="0-1234-56789-01-2" />
              </label>
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-2 gap-3">
              {INDUSTRIES.map((ind) => (
                <button key={ind.code} type="button" onClick={() => update({ industry: ind.code, selectedModules: ind.modules })} className={`rounded-lg border p-4 text-left text-sm font-medium transition-colors ${data.industry === ind.code ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]' : 'border-[var(--color-border)] text-[var(--color-foreground)] hover:border-[var(--color-primary)]/50'}`}>
                  {ind.label}
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-2 gap-2">
              {MODULES.map((mod) => (
                <label key={mod.code} className="flex items-center gap-2 rounded-md border border-[var(--color-border)] p-3 text-sm hover:bg-[var(--color-accent)]/30">
                  <input type="checkbox" checked={data.selectedModules.includes(mod.code)} disabled={mod.code === 'finance'} onChange={() => toggleModule(mod.code)} className="rounded" />
                  {mod.label}
                </label>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              {STRUCTURES.map((s) => (
                <button key={s} type="button" onClick={() => update({ companyStructure: s })} className={`w-full rounded-lg border p-4 text-left text-sm font-medium transition-colors ${data.companyStructure === s ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10' : 'border-[var(--color-border)] hover:border-[var(--color-primary)]/50'}`}>
                  {s}
                </button>
              ))}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <label className="block text-sm font-medium text-[var(--color-foreground)]">Admin Name
                <input className={inputClass} value={data.adminName} onChange={(e) => update({ adminName: e.target.value })} placeholder="สมชาย ตัวอย่าง" />
              </label>
              <p className="text-sm text-[var(--color-muted-foreground)]">Sign-in email: {userEmail || '—'}</p>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <label className="block text-sm font-medium text-[var(--color-foreground)]">Go-Live Date
                <input className={inputClass} type="date" value={data.goLiveDate} onChange={(e) => update({ goLiveDate: e.target.value })} />
              </label>
              <div className="rounded-md bg-[var(--color-accent)]/30 p-4 text-sm">
                <p className="font-medium">Summary</p>
                <ul className="mt-2 space-y-1 text-[var(--color-muted-foreground)]">
                  <li>Company: {data.companyName || '—'}</li>
                  <li>Industry: {INDUSTRIES.find((i) => i.code === data.industry)?.label ?? '—'}</li>
                  <li>Modules: {data.selectedModules.length} selected</li>
                  <li>Structure: {data.companyStructure}</li>
                  <li>Admin: {data.adminName || '—'}</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Navigation */}
        <div className="flex justify-between">
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0}>
            <ChevronLeft className="h-4 w-4" /> Back
          </Button>
          {step < 5 ? (
            <Button variant="primary" onClick={() => setStep((s) => s + 1)} disabled={!canContinue}>
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button variant="primary" onClick={handleSubmit} disabled={submitting}>
              {submitting ? 'Setting up...' : 'Complete Setup'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
