import { useEffect, useMemo, useState } from "react";
import { Image, Platform, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import {
  createBooking,
  fetchStaff,
  fetchStaffAvailability,
  type AvailabilitySlot,
} from "../src/api/client";
import type { StaffRow } from "../src/api/types";
import { useApp } from "../src/context/AppContext";
import {
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  Muted,
  PrimaryButton,
  Screen,
  SectionHeader,
} from "../src/components/ui";
import {
  BookingDatePicker,
  bookingDateBounds,
} from "../src/components/BookingDatePicker";
import {
  calculateRequiredAdvance,
  combineLocalDateTime,
  formatDayLabel,
  formatMoney,
  toLocalDateKey,
} from "../src/lib/format";

const MAX_PROOF_BYTES = 5 * 1024 * 1024;

function defaultBookDateKey() {
  const today = toLocalDateKey(new Date());
  const hour = new Date().getHours();
  // After 6pm, default to tomorrow (same idea as web booking).
  if (hour >= 18) {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toLocalDateKey(d);
  }
  return today;
}

async function uriToDataUrl(uri: string, mimeFallback: string): Promise<string | null> {
  try {
    const res = await fetch(uri);
    const blob = await res.blob();
    if (!blob.size) return null;
    if (blob.size > MAX_PROOF_BYTES) return null;
    const mime = blob.type || mimeFallback;
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]!);
    }
    if (typeof btoa !== "function") return null;
    const b64 = btoa(binary);
    return `data:${mime};base64,${b64}`;
  } catch {
    return null;
  }
}

export default function BookScreen() {
  const { ready, bundle, theme, profile, updateProfile, refresh, showFlash } =
    useApp();
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [orgId, setOrgId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [staffId, setStaffId] = useState("");
  const dateBounds = useMemo(() => bookingDateBounds(30), []);
  const [dateKey, setDateKey] = useState(defaultBookDateKey);
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedIso, setSelectedIso] = useState("");
  const [notes, setNotes] = useState("");
  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [phone, setPhone] = useState(profile.phone);
  const [email, setEmail] = useState(profile.email);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [proofBase64, setProofBase64] = useState<string | null>(null);
  const [proofName, setProofName] = useState("payment-proof.jpg");

  const salons = bundle?.salons ?? [];
  const services = useMemo(
    () =>
      (bundle?.services ?? []).filter((s) => !orgId || s.organization_id === orgId),
    [bundle?.services, orgId]
  );
  const selectedService = services.find((s) => s.id === serviceId);
  const selectedSalon = salons.find((s) => s.id === orgId);
  const selectedStaff = staff.find((s) => s.id === staffId);
  const requiredAdvance = useMemo(
    () =>
      calculateRequiredAdvance(Number(selectedService?.price) || 0, selectedSalon),
    [selectedSalon, selectedService?.price]
  );

  useEffect(() => {
    setProofPreview(null);
    setProofBase64(null);
    setProofName("payment-proof.jpg");
  }, [orgId, serviceId]);

  useEffect(() => {
    setFirstName(profile.firstName);
    setLastName(profile.lastName);
    setPhone(profile.phone);
    setEmail(profile.email);
  }, [profile.firstName, profile.lastName, profile.phone, profile.email]);

  useEffect(() => {
    if (!bundle) return;
    if (!orgId && salons[0]?.id) setOrgId(salons[0].id);
  }, [bundle, orgId, salons]);

  useEffect(() => {
    if (!orgId) {
      setStaff([]);
      return;
    }
    void (async () => {
      setLoadingStaff(true);
      try {
        const res = await fetchStaff(orgId);
        setStaff(res.staff);
        setStaffId((prev) =>
          res.staff.some((s) => s.id === prev) ? prev : res.staff[0]?.id || ""
        );
        setLocalError(null);
      } catch (e) {
        setLocalError(e instanceof Error ? e.message : "Could not load staff");
        setStaff([]);
      } finally {
        setLoadingStaff(false);
      }
    })();
  }, [orgId]);

  useEffect(() => {
    if (!serviceId && services[0]?.id) setServiceId(services[0].id);
    if (serviceId && !services.some((s) => s.id === serviceId)) {
      setServiceId(services[0]?.id || "");
    }
  }, [services, serviceId]);

  useEffect(() => {
    if (!orgId || !staffId || !serviceId || !dateKey) {
      setSlots([]);
      setSelectedIso("");
      return;
    }
    let cancelled = false;
    void (async () => {
      setSlotsLoading(true);
      try {
        const res = await fetchStaffAvailability({
          organizationId: orgId,
          date: dateKey,
          staffId,
          serviceIds: [serviceId],
        });
        if (cancelled) return;
        setSlots(res.slots ?? []);
        setSelectedIso((prev) => {
          const stillOpen = (res.slots ?? []).some(
            (s) => s.iso === prev && s.available
          );
          if (stillOpen) return prev;
          const firstOpen = (res.slots ?? []).find((s) => s.available);
          return firstOpen?.iso || "";
        });
      } catch {
        if (!cancelled) {
          setSlots([]);
          setSelectedIso("");
        }
      } finally {
        if (!cancelled) setSlotsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orgId, staffId, serviceId, dateKey]);

  const selectedSlot = slots.find((s) => s.iso === selectedIso && s.available);
  const openSlotCount = slots.filter((s) => s.available).length;
  const bookedSlotCount = slots.filter((s) => s.booked || !s.available).length;
  const advanceReady = requiredAdvance <= 0 || Boolean(proofBase64);

  async function pickPaymentProof() {
    setLocalError(null);
    if (Platform.OS !== "web") {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setLocalError("Allow photo access to upload your payment screenshot.");
        return;
      }
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
      base64: true,
    });
    if (picked.canceled || !picked.assets?.[0]) return;
    const asset = picked.assets[0];
    if ((asset.fileSize ?? 0) > MAX_PROOF_BYTES) {
      setLocalError("Screenshot must be 5 MB or smaller.");
      return;
    }
    const mime =
      asset.mimeType ||
      (asset.uri.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg");
    let dataUrl = asset.base64
      ? `data:${mime};base64,${asset.base64}`
      : null;
    // Web / some devices omit base64 — convert from the picked URI.
    if (!dataUrl) {
      dataUrl = await uriToDataUrl(asset.uri, mime);
    }
    if (!dataUrl) {
      setLocalError("Could not read that image. Try another screenshot.");
      return;
    }
    const b64Part = dataUrl.split(",")[1] || "";
    if (b64Part.length * 0.75 > MAX_PROOF_BYTES) {
      setLocalError("Screenshot must be 5 MB or smaller.");
      return;
    }
    setProofPreview(asset.uri);
    setProofBase64(dataUrl);
    setProofName(
      asset.fileName || `payment-proof.${mime.includes("png") ? "png" : "jpg"}`
    );
  }

  if (!ready) return <LoadingState label="Preparing booking…" />;
  if (!bundle) return <ErrorState message="App not synced" onRetry={() => void refresh()} />;

  if (!bundle.config.settings.features.online_appointments) {
    return (
      <Screen>
        <EmptyState
          title="Booking unavailable"
          body="Online appointments are disabled for this customer app."
        />
      </Screen>
    );
  }

  async function submit() {
    setLocalError(null);
    if (!orgId || !serviceId || !staffId || !phone.trim() || !firstName.trim()) {
      setLocalError("Salon, service, stylist, first name, and phone are required.");
      setStep(3);
      return;
    }
    if (!dateKey || !selectedIso || !selectedSlot) {
      setLocalError("Pick an open time slot for this stylist.");
      setStep(2);
      return;
    }
    if (requiredAdvance > 0 && !proofBase64) {
      setLocalError(
        `Advance of ${formatMoney(requiredAdvance)} is required. Upload your payment screenshot.`
      );
      setStep(3);
      return;
    }
    setSubmitting(true);
    try {
      await updateProfile({ firstName, lastName, phone, email });
      const iso = selectedSlot.iso || combineLocalDateTime(dateKey, selectedSlot.label);
      const res = await createBooking({
        organizationId: orgId,
        firstName: firstName.trim(),
        lastName: lastName.trim() || undefined,
        phone: phone.trim(),
        email: email.trim() || undefined,
        scheduledAt: iso,
        staffId,
        serviceIds: [serviceId],
        notes: notes.trim() || undefined,
        advanceAmount: requiredAdvance > 0 ? requiredAdvance : undefined,
        advanceMethod: requiredAdvance > 0 ? "OTHER" : undefined,
        paymentProofBase64: proofBase64 || undefined,
        paymentProofName: proofName,
      });
      setProofBase64(null);
      setProofPreview(null);
      await refresh();
      showFlash({
        tone: res.pendingApproval ? "info" : "success",
        title: res.pendingApproval
          ? "Booking submitted — pending approval"
          : "Booking confirmed",
        body: res.pendingApproval
          ? `Payment screenshot received${
              res.bookingNumber ? ` for #${res.bookingNumber}` : ""
            }. The salon will confirm after reviewing your advance.`
          : res.bookingNumber
            ? `Booking #${res.bookingNumber} is in. Find it under My bookings.`
            : "Your booking was created. Find it under My bookings.",
      });
      router.replace("/bookings");
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : "Booking failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen bottomPad={48}>
      <Text style={{ fontSize: 13, fontWeight: "800", color: theme.primary }}>
        STEP {step} OF 3
      </Text>
      <Text style={{ fontSize: 24, fontWeight: "800", color: theme.text, letterSpacing: -0.3 }}>
        {step === 1 ? "Salon & service" : step === 2 ? "Stylist & time" : "Your details"}
      </Text>

      {bundle.config.settings.experience.bookingInstructions ? (
        <Card>
          <Muted>{bundle.config.settings.experience.bookingInstructions}</Muted>
        </Card>
      ) : null}

      <View style={{ flexDirection: "row", gap: 8 }}>
        {[1, 2, 3].map((n) => (
          <View
            key={n}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 999,
              backgroundColor: n <= step ? theme.primary : theme.border,
            }}
          />
        ))}
      </View>

      {step === 1 ? (
        <>
          <SectionHeader title="Salon" />
          {!salons.length ? (
            <EmptyState title="No salons" body="This app has no assigned bookable salons." />
          ) : (
            <View style={{ gap: 8 }}>
              {salons.map((s) => (
                <Card
                  key={s.id}
                  onPress={() => setOrgId(s.id)}
                  style={{
                    borderColor: orgId === s.id ? theme.primary : theme.border,
                    borderWidth: orgId === s.id ? 2 : 1,
                  }}
                >
                  <Text style={{ fontWeight: "800", color: theme.text }}>{s.name}</Text>
                  <Muted>
                    {[s.city, s.address].filter(Boolean).join(" · ") || "Assigned salon"}
                  </Muted>
                </Card>
              ))}
            </View>
          )}

          <SectionHeader title="Service" />
          {!services.length ? (
            <Muted>No services for this salon.</Muted>
          ) : (
            <View style={{ gap: 8 }}>
              {services.map((s) => (
                <Card
                  key={s.id}
                  onPress={() => setServiceId(s.id)}
                  style={{
                    borderColor: serviceId === s.id ? theme.primary : theme.border,
                    borderWidth: serviceId === s.id ? 2 : 1,
                  }}
                >
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: "800", color: theme.text }}>{s.name}</Text>
                      <Muted>
                        {s.duration_minutes} min
                        {s.loyalty_points != null && s.loyalty_points > 0
                          ? ` · +${s.loyalty_points} pts`
                          : ""}
                      </Muted>
                      {s.description ? <Muted>{s.description}</Muted> : null}
                    </View>
                    <Text style={{ fontWeight: "900", color: theme.primary }}>
                      {formatMoney(s.price)}
                    </Text>
                  </View>
                </Card>
              ))}
            </View>
          )}

          <PrimaryButton
            label="Continue"
            disabled={!orgId || !serviceId}
            onPress={() => setStep(2)}
          />
        </>
      ) : null}

      {step === 2 ? (
        <>
          <SectionHeader title="Stylist" />
          {loadingStaff ? (
            <Muted>Loading stylists…</Muted>
          ) : !staff.length ? (
            <EmptyState
              title="No stylists online"
              body="No online-bookable staff for this salon right now."
            />
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {staff.map((s) => (
                <Chip
                  key={s.id}
                  label={s.fullName}
                  sublabel={s.jobTitle || undefined}
                  active={staffId === s.id}
                  onPress={() => setStaffId(s.id)}
                />
              ))}
            </View>
          )}

          <SectionHeader title="Date" />
          <BookingDatePicker
            value={dateKey}
            onChange={setDateKey}
            minKey={dateBounds.minKey}
            maxKey={dateBounds.maxKey}
          />

          <SectionHeader
            title={`Time · ${selectedStaff?.fullName || "Stylist"} · ${formatDayLabel(dateKey)}`}
          />
          {slotsLoading ? (
            <Muted>Loading open and booked slots…</Muted>
          ) : !slots.length ? (
            <EmptyState
              title="No slots this day"
              body="Try another date, or pick a different stylist."
            />
          ) : (
            <>
              <Muted>
                {openSlotCount} open · {bookedSlotCount} booked for{" "}
                {selectedStaff?.fullName || "this stylist"}
              </Muted>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {slots.map((s) => (
                  <Chip
                    key={`${s.iso}-${s.staffId}`}
                    label={s.label}
                    active={selectedIso === s.iso && s.available}
                    booked={!s.available}
                    sublabel={
                      !s.available
                        ? `Booked · ${s.staffName || selectedStaff?.fullName || "staff"}`
                        : undefined
                    }
                    onPress={() => setSelectedIso(s.iso)}
                  />
                ))}
              </View>
            </>
          )}

          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <PrimaryButton
                label="Back"
                onPress={() => setStep(1)}
                style={{ backgroundColor: theme.muted }}
              />
            </View>
            <View style={{ flex: 2 }}>
              <PrimaryButton
                label="Continue"
                disabled={!staffId || !dateKey || !selectedSlot}
                onPress={() => setStep(3)}
              />
            </View>
          </View>
        </>
      ) : null}

      {step === 3 ? (
        <>
          <Card>
            <Text style={{ fontWeight: "800", color: theme.text }}>Summary</Text>
            <Muted>
              {selectedSalon?.name || "Salon"}
              {"\n"}
              {selectedService?.name || "Service"}
              {selectedService ? ` · ${formatMoney(selectedService.price)}` : ""}
              {"\n"}
              {selectedStaff?.fullName || "Stylist"}
              {"\n"}
              {formatDayLabel(dateKey)} ({dateKey}) at{" "}
              {selectedSlot?.label || "—"}
              {"\n"}
              {selectedStaff
                ? `With ${selectedStaff.fullName}`
                : "Stylist selected"}
              {requiredAdvance > 0
                ? `\nAdvance due: ${formatMoney(requiredAdvance)}`
                : ""}
            </Muted>
          </Card>

          <Field label="First name" value={firstName} onChangeText={setFirstName} />
          <Field label="Last name" value={lastName} onChangeText={setLastName} />
          <Field
            label="Phone"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
            hint="Used for bookings & loyalty sync"
          />
          <Field
            label="Email (optional)"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />
          <Field
            label="Notes (optional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Allergies, preferences…"
          />

          {requiredAdvance > 0 ? (
            <Card>
              <Text style={{ fontWeight: "800", color: theme.danger }}>
                Advance of {formatMoney(requiredAdvance)} is required to secure your
                booking.
              </Text>
              <Muted>
                {selectedSalon?.booking_payment_instructions?.trim() ||
                  "Please send payment and upload a screenshot below. The salon confirms after review."}
              </Muted>

              {(selectedSalon?.payment_accounts ?? []).length > 0 ? (
                <View style={{ gap: 8, marginTop: 8 }}>
                  <Text style={{ fontWeight: "800", color: theme.text, fontSize: 13 }}>
                    Send to
                  </Text>
                  {(selectedSalon?.payment_accounts ?? []).map((a) => (
                    <View
                      key={a.id}
                      style={{
                        borderWidth: 1,
                        borderColor: theme.border,
                        borderRadius: 12,
                        padding: 10,
                        backgroundColor: theme.bgSoft,
                        gap: 2,
                      }}
                    >
                      <Text style={{ fontWeight: "800", color: theme.text }}>
                        {a.label}
                        {a.account_type ? ` · ${a.account_type}` : ""}
                      </Text>
                      {a.account_title ? (
                        <Muted>Title: {a.account_title}</Muted>
                      ) : null}
                      {a.bank_name ? <Muted>Bank: {a.bank_name}</Muted> : null}
                      <Text
                        style={{
                          fontWeight: "800",
                          color: theme.primary,
                          letterSpacing: 0.3,
                        }}
                      >
                        {a.account_number}
                      </Text>
                      {a.extra_note ? <Muted>{a.extra_note}</Muted> : null}
                    </View>
                  ))}
                </View>
              ) : null}

              <SectionHeader title="Payment screenshot *" />
              {proofPreview ? (
                <View style={{ gap: 10 }}>
                  <Image
                    source={{ uri: proofPreview }}
                    style={{
                      width: "100%",
                      height: 180,
                      borderRadius: 12,
                      backgroundColor: theme.border,
                    }}
                    resizeMode="cover"
                  />
                  <Pressable onPress={() => void pickPaymentProof()}>
                    <Text style={{ color: theme.primary, fontWeight: "800" }}>
                      Replace screenshot
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <PrimaryButton
                  label="Upload payment screenshot"
                  onPress={() => void pickPaymentProof()}
                  style={{ backgroundColor: theme.primary }}
                />
              )}
              <Muted>JPG, PNG, or WebP · max 5 MB</Muted>
            </Card>
          ) : null}

          {localError ? (
            <Text style={{ color: theme.danger, fontWeight: "700" }}>{localError}</Text>
          ) : null}

          {requiredAdvance > 0 && !proofBase64 ? (
            <Muted>
              Upload your payment screenshot above to unlock the submit button.
            </Muted>
          ) : null}

          <View style={{ gap: 10, width: "100%" }}>
            <PrimaryButton
              label={
                submitting
                  ? "Submitting…"
                  : requiredAdvance > 0 && !proofBase64
                    ? "Upload screenshot first"
                    : requiredAdvance > 0
                      ? "Submit booking"
                      : "Confirm booking"
              }
              disabled={submitting || !advanceReady}
              onPress={() => void submit()}
            />
            <PrimaryButton
              label="Back"
              onPress={() => setStep(2)}
              style={{ backgroundColor: theme.muted }}
            />
          </View>
        </>
      ) : null}
    </Screen>
  );
}
