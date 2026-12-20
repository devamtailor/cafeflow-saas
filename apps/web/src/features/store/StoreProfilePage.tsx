import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../services/api";
import { Badge, Button, Card, Input, Spinner } from "../../components/ui";

interface StoreProfile {
  displayName: string;
  tagline: string;
  description: string;
  phone: string;
  openingHours: string;
  isPublicVisible: boolean;
  address: {
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  branding: {
    primaryHex: string;
    accentHex: string;
    surfaceHex: string;
  };
}

interface StoreSettings {
  acceptingDineIn: boolean;
  acceptingTakeaway: boolean;
  acceptingDelivery: boolean;
  allowGuestCheckout: boolean;
  deliveryFeeMinor: number;
  minDeliveryOrderMinor: number;
  orderNumberPrefix: string;
  gstNumber: string;
}

export function StoreProfilePage() {
  const { orgId = "", storeId = "" } = useParams();
  const qc = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ["store", orgId, storeId, "profile"],
    queryFn: () => apiRequest<{ profile: StoreProfile }>(`/orgs/${orgId}/stores/${storeId}/profile`),
  });

  const settingsQuery = useQuery({
    queryKey: ["store", orgId, storeId, "settings"],
    queryFn: () => apiRequest<{ settings: StoreSettings }>(`/orgs/${orgId}/stores/${storeId}/settings`),
  });

  const [displayName, setDisplayName] = useState("");
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [phone, setPhone] = useState("");
  const [openingHours, setOpeningHours] = useState("");
  const [isPublicVisible, setIsPublicVisible] = useState(true);
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [country, setCountry] = useState("India");
  const [primaryHex, setPrimaryHex] = useState("#4A2C2A");
  const [accentHex, setAccentHex] = useState("#C48341");

  const [acceptingDineIn, setAcceptingDineIn] = useState(true);
  const [acceptingTakeaway, setAcceptingTakeaway] = useState(true);
  const [acceptingDelivery, setAcceptingDelivery] = useState(true);
  const [allowGuestCheckout, setAllowGuestCheckout] = useState(true);
  const [deliveryFeeRupees, setDeliveryFeeRupees] = useState("0");
  const [minDeliveryRupees, setMinDeliveryRupees] = useState("0");
  const [orderPrefix, setOrderPrefix] = useState("CF");
  const [gstNumber, setGstNumber] = useState("");

  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  useEffect(() => {
    const p = profileQuery.data?.profile;
    if (!p) return;
    setDisplayName(p.displayName || "");
    setTagline(p.tagline || "");
    setDescription(p.description || "");
    setPhone(p.phone || "");
    setOpeningHours(p.openingHours || "");
    setIsPublicVisible(Boolean(p.isPublicVisible));
    setLine1(p.address?.line1 || "");
    setCity(p.address?.city || "");
    setStateName(p.address?.state || "");
    setPostalCode(p.address?.postalCode || "");
    setCountry(p.address?.country || "India");
    setPrimaryHex(p.branding?.primaryHex || "#4A2C2A");
    setAccentHex(p.branding?.accentHex || "#C48341");
  }, [profileQuery.data]);

  useEffect(() => {
    const s = settingsQuery.data?.settings;
    if (!s) return;
    setAcceptingDineIn(Boolean(s.acceptingDineIn));
    setAcceptingTakeaway(Boolean(s.acceptingTakeaway));
    setAcceptingDelivery(Boolean(s.acceptingDelivery));
    setAllowGuestCheckout(Boolean(s.allowGuestCheckout));
    setDeliveryFeeRupees(String((s.deliveryFeeMinor || 0) / 100));
    setMinDeliveryRupees(String((s.minDeliveryOrderMinor || 0) / 100));
    setOrderPrefix(s.orderNumberPrefix || "CF");
    setGstNumber(s.gstNumber || "");
  }, [settingsQuery.data]);

  const saveProfile = useMutation({
    mutationFn: () =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/profile`, {
        method: "PUT",
        body: JSON.stringify({
          displayName,
          tagline,
          description,
          phone,
          openingHours,
          isPublicVisible,
          address: { line1, city, state: stateName, postalCode, country },
          branding: { primaryHex, accentHex },
        }),
      }),
    onSuccess: () => {
      setProfileMsg("Store profile saved.");
      void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "profile"] });
    },
    onError: (err: Error) => setProfileMsg(`Error: ${err.message}`),
  });

  const saveSettings = useMutation({
    mutationFn: () =>
      apiRequest(`/orgs/${orgId}/stores/${storeId}/settings`, {
        method: "PUT",
        body: JSON.stringify({
          acceptingDineIn,
          acceptingTakeaway,
          acceptingDelivery,
          allowGuestCheckout,
          deliveryFeeMinor: Math.max(0, Math.round(Number(deliveryFeeRupees || 0) * 100)),
          minDeliveryOrderMinor: Math.max(0, Math.round(Number(minDeliveryRupees || 0) * 100)),
          orderNumberPrefix: orderPrefix.toUpperCase(),
          gstNumber,
        }),
      }),
    onSuccess: () => {
      setSettingsMsg("Store operational settings saved.");
      void qc.invalidateQueries({ queryKey: ["store", orgId, storeId, "settings"] });
    },
    onError: (err: Error) => setSettingsMsg(`Error: ${err.message}`),
  });

  if (profileQuery.isLoading || settingsQuery.isLoading) return <Spinner label="Loading store profile..." />;
  if (profileQuery.isError) {
    return (
      <Card className="p-6 text-sm text-red-700">
        Unable to load store profile: {(profileQuery.error as Error).message}
      </Card>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-ink">Store Profile & Channel Settings</h1>
          <p className="text-xs text-ink-muted">Manage customer-facing storefront branding, contact details, and ordering channels.</p>
        </div>
        <Badge tone={isPublicVisible ? "success" : "warning"}>
          {isPublicVisible ? "Storefront Public" : "Storefront Hidden"}
        </Badge>
      </div>

      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-bold text-ink">Public Storefront Identity</h2>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setProfileMsg(null);
            saveProfile.mutate();
          }}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input label="Display Name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required minLength={2} />
            <Input label="Tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="Small-batch specialty coffee" />
            <Input label="Contact Phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" />
            <Input label="Opening Hours" value={openingHours} onChange={(e) => setOpeningHours(e.target.value)} placeholder="08:00 AM – 10:30 PM" />
          </div>

          <div className="space-y-1">
            <label htmlFor="store-desc" className="block text-xs font-semibold text-ink">
              Description
            </label>
            <textarea
              id="store-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-sm text-ink focus:outline-none focus:ring-2 focus:ring-espresso/20 focus:border-espresso"
              placeholder="Tell customers about your cafe..."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-border">
            <Input label="Address Line 1" value={line1} onChange={(e) => setLine1(e.target.value)} className="md:col-span-2" />
            <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} />
            <Input label="State" value={stateName} onChange={(e) => setStateName(e.target.value)} />
            <Input label="Postal Code" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
            <Input label="Country" value={country} onChange={(e) => setCountry(e.target.value)} />
            <Input label="Primary Brand Hex" value={primaryHex} onChange={(e) => setPrimaryHex(e.target.value)} />
            <Input label="Accent Brand Hex" value={accentHex} onChange={(e) => setAccentHex(e.target.value)} />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-ink">
            <input
              type="checkbox"
              checked={isPublicVisible}
              onChange={(e) => setIsPublicVisible(e.target.checked)}
              className="rounded border-border"
            />
            Publish storefront publicly on /s/:slug
          </label>

          <div className="flex items-center gap-3">
            <Button type="submit" disabled={saveProfile.isPending}>
              {saveProfile.isPending ? "Saving..." : "Save Store Profile"}
            </Button>
            {profileMsg && (
              <span className={`text-xs font-medium ${profileMsg.startsWith("Error") ? "text-red-700" : "text-emerald-700"}`}>
                {profileMsg}
              </span>
            )}
          </div>
        </form>
      </Card>

      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-bold text-ink">Ordering Channels & Tax Settings</h2>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setSettingsMsg(null);
            saveSettings.mutate();
          }}
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-semibold text-ink">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={acceptingDineIn} onChange={(e) => setAcceptingDineIn(e.target.checked)} />
              Accept Dine-In
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={acceptingTakeaway} onChange={(e) => setAcceptingTakeaway(e.target.checked)} />
              Accept Takeaway
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={acceptingDelivery} onChange={(e) => setAcceptingDelivery(e.target.checked)} />
              Accept Delivery
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={allowGuestCheckout} onChange={(e) => setAllowGuestCheckout(e.target.checked)} />
              Guest Checkout
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Input
              label="Delivery Fee (₹)"
              type="number"
              min="0"
              step="1"
              value={deliveryFeeRupees}
              onChange={(e) => setDeliveryFeeRupees(e.target.value)}
            />
            <Input
              label="Min Delivery Order (₹)"
              type="number"
              min="0"
              step="1"
              value={minDeliveryRupees}
              onChange={(e) => setMinDeliveryRupees(e.target.value)}
            />
            <Input
              label="Order Prefix"
              value={orderPrefix}
              onChange={(e) => setOrderPrefix(e.target.value.toUpperCase())}
              minLength={2}
              maxLength={6}
            />
            <Input label="GSTIN" value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} placeholder="27ABCDE1234F1Z5" />
          </div>

          <div className="flex items-center gap-3">
            <Button type="submit" disabled={saveSettings.isPending}>
              {saveSettings.isPending ? "Saving..." : "Save Channel Settings"}
            </Button>
            {settingsMsg && (
              <span className={`text-xs font-medium ${settingsMsg.startsWith("Error") ? "text-red-700" : "text-emerald-700"}`}>
                {settingsMsg}
              </span>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
}
