import { z } from "zod";
import { parseDateParam } from "./date-param";
import { AGENT_ROLES, CLIENT_TYPES, ROOM_TYPES } from "./roles";
import { SUBSCRIPTION_PLAN_IDS } from "./subscription-plans";
import { PAYMENT_METHODS } from "./payment-methods";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const emailSchema = z
  .string({ required_error: "L'email est requis." })
  .trim()
  .toLowerCase()
  .min(1, "L'email est requis.")
  .max(254, "Email trop long.")
  .email("Adresse email invalide.");

export const passwordSchema = z
  .string({ required_error: "Le mot de passe est requis." })
  .min(8, "Le mot de passe doit contenir au moins 8 caractères.")
  .max(128, "Le mot de passe est trop long.")
  .regex(/[a-z]/, "Le mot de passe doit contenir une minuscule.")
  .regex(/[A-Z]/, "Le mot de passe doit contenir une majuscule.")
  .regex(/\d/, "Le mot de passe doit contenir un chiffre.");

const fullNameSchema = z
  .string({ required_error: "Le nom complet est requis." })
  .trim()
  .min(2, "Le nom complet doit contenir au moins 2 caractères.")
  .max(100, "Le nom complet est trop long.");

export const registerSchema = z
  .object({
    fullName: fullNameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string({ required_error: "Confirmez le mot de passe." }),
    clientType: z.enum(CLIENT_TYPES, {
      errorMap: () => ({ message: "Choisissez un profil valide." }),
    }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Les mots de passe ne correspondent pas.",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string({ required_error: "Le mot de passe est requis." }).min(1, "Le mot de passe est requis."),
});

export const createAgentSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  role: z.enum(AGENT_ROLES, {
    errorMap: () => ({ message: "Le rôle doit être agent de suivi ou agent de paiement." }),
  }),
  temporaryPassword: passwordSchema,
});

const equipmentSchema = z
  .union([z.array(z.string()), z.string()])
  .default([])
  .transform((v) => (Array.isArray(v) ? v : v.split(",")))
  .transform((arr) => Array.from(new Set(arr.map((s) => s.trim()).filter(Boolean))))
  .pipe(
    z
      .array(z.string().max(40, "Un équipement est trop long (40 caractères max)."))
      .max(20, "20 équipements maximum."),
  );

export const roomSchema = z.object({
  name: z
    .string({ required_error: "Le nom est requis." })
    .trim()
    .min(2, "Le nom doit contenir au moins 2 caractères.")
    .max(80, "Le nom est trop long."),
  type: z.enum(ROOM_TYPES, { errorMap: () => ({ message: "Type de salle invalide." }) }),
  capacity: z.coerce
    .number({ invalid_type_error: "La capacité doit être un nombre." })
    .int("La capacité doit être un nombre entier.")
    .min(1, "La capacité doit être d'au moins 1 personne.")
    .max(500, "La capacité ne peut pas dépasser 500 personnes."),
  equipment: equipmentSchema,
});

export const roomUpdateSchema = roomSchema.partial();

const timeSchema = (label: string) =>
  z.string({ required_error: `${label} est requise.` }).regex(TIME_RE, `${label} doit être au format HH:mm.`);

export const settingsSchema = z
  .object({
    openingTime: timeSchema("L'heure d'ouverture"),
    closingTime: timeSchema("L'heure de fermeture"),
    maxDurationMinutes: z.coerce
      .number({ invalid_type_error: "La durée maximale doit être un nombre." })
      .int("La durée maximale doit être un nombre entier.")
      .positive("La durée maximale doit être positive.")
      .max(1440, "La durée maximale ne peut pas dépasser 24h."),
    bufferMinutes: z.coerce
      .number({ invalid_type_error: "Le temps tampon doit être un nombre." })
      .int("Le temps tampon doit être un nombre entier.")
      .min(0, "Le temps tampon ne peut pas être négatif.")
      .max(240, "Le temps tampon ne peut pas dépasser 240 minutes."),
  })
  .refine((s) => s.openingTime < s.closingTime, {
    message: "L'heure d'ouverture doit être avant l'heure de fermeture.",
    path: ["closingTime"],
  });

/** A validated `YYYY-MM-DD` date; impossible days such as 2026-02-31 are rejected. */
const dateStringSchema = z
  .string({ required_error: "La date est requise." })
  .regex(DATE_RE, "La date doit être au format AAAA-MM-JJ.")
  .refine((d) => parseDateParam(d) !== null, "Date invalide.");

export const availabilityQuerySchema = z.object({
  date: dateStringSchema,
  startTime: timeSchema("L'heure de début"),
  durationMinutes: z.coerce
    .number({ invalid_type_error: "La durée doit être un nombre." })
    .int("La durée doit être un nombre entier de minutes.")
    .positive("La durée doit être supérieure à 0."),
  participants: z.coerce
    .number({ invalid_type_error: "Le nombre de personnes doit être un nombre." })
    .int("Le nombre de personnes doit être un entier.")
    .positive("Le nombre de personnes doit être supérieur à 0."),
  roomType: z
    .enum(ROOM_TYPES, { errorMap: () => ({ message: "Type de salle invalide." }) })
    .optional(),
});

export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;
export type SettingsInput = z.infer<typeof settingsSchema>;
export type RoomInput = z.infer<typeof roomSchema>;

export const createBookingSchema = z.object({
  roomId: z.string({ required_error: "La salle est requise." }).min(1, "La salle est requise."),
  date: dateStringSchema,
  startTime: timeSchema("L'heure de début"),
  durationMinutes: z.coerce
    .number({ invalid_type_error: "La durée doit être un nombre." })
    .int("La durée doit être un nombre entier de minutes.")
    .positive("La durée doit être supérieure à 0."),
  participants: z.coerce
    .number({ invalid_type_error: "Le nombre de personnes doit être un nombre." })
    .int("Le nombre de personnes doit être un entier.")
    .positive("Le nombre de personnes doit être supérieur à 0."),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

// US-14: the follow-up agent's planning for one day (today when omitted).
export const planningQuerySchema = z.object({
  date: dateStringSchema.optional(),
});

export type PlanningQuery = z.infer<typeof planningQuerySchema>;

// B-01: a client subscribes to a monthly plan.
export const subscribeSchema = z.object({
  plan: z.enum(SUBSCRIPTION_PLAN_IDS, {
    errorMap: () => ({ message: "Formule d'abonnement invalide." }),
  }),
});

export type SubscribeInput = z.infer<typeof subscribeSchema>;

const millimesSchema = (label: string) =>
  z.coerce
    .number({ invalid_type_error: `${label} doit être un nombre.` })
    .int(`${label} doit être un nombre entier de millimes.`)
    .min(0, `${label} ne peut pas être négatif.`)
    .max(10_000_000, `${label} est trop élevé.`);

export const roomRateSchema = z
  .object({
    type: z.enum(ROOM_TYPES, { errorMap: () => ({ message: "Type de salle invalide." }) }),
    hourlyMillimes: millimesSchema("Le tarif horaire"),
    dailyMillimes: millimesSchema("Le tarif journalier"),
  })
  .refine((r) => r.dailyMillimes >= r.hourlyMillimes, {
    message: "Le tarif journalier doit être au moins égal au tarif horaire.",
    path: ["dailyMillimes"],
  });

export const roomRatesSchema = z
  .object({
    rates: z
      .array(roomRateSchema)
      .length(ROOM_TYPES.length, "La grille doit couvrir les quatre types de salle.")
      .refine((rows) => new Set(rows.map((r) => r.type)).size === rows.length, {
        message: "Chaque type de salle doit apparaître une seule fois.",
      }),
  })
  .refine((d) => new Set(d.rates.map((r) => r.type)).size === ROOM_TYPES.length, {
    message: "La grille doit couvrir les quatre types de salle.",
    path: ["rates"],
  });

export type RoomRateInput = z.infer<typeof roomRateSchema>;

export const dashboardQuerySchema = z.object({
  days: z.coerce
    .number({ invalid_type_error: "La période doit être un nombre de jours." })
    .int("La période doit être un nombre entier de jours.")
    .min(1, "La période doit être d'au moins 1 jour.")
    .max(365, "La période ne peut pas dépasser 365 jours."),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

// US-12: the payment agent records how the booking was paid.
export const recordPaymentSchema = z.object({
  method: z.enum(PAYMENT_METHODS, {
    errorMap: () => ({ message: "Mode de paiement invalide." }),
  }),
});

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;

// B-03: marking one notification read (or every notification when id is omitted).
export const markNotificationsReadSchema = z
  .object({
    id: z.string().trim().min(1, "Notification invalide.").optional(),
  })
  .default({});

export type MarkNotificationsReadInput = z.infer<typeof markNotificationsReadSchema>;
