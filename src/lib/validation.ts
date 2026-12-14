import { z } from "zod";

// Shared validation rules used by Profile, Checkout and Add-Address forms.
export const addressSchema = z.object({
  label: z.string().trim().max(30),
  line1: z.string().trim().min(3, "Enter a street address").max(200),
  line2: z.string().trim().max(200),
  city: z.string().trim().min(2, "Enter a city").max(60),
  state: z.string().trim().max(60),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a 6-digit pincode"),
});
export type AddressFormValues = z.infer<typeof addressSchema>;

export const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your name").max(100),
  phone: z.string().trim().regex(/^$|^[0-9+\- ]{7,15}$/, "Enter a valid phone number"),
});
export type ProfileFormValues = z.infer<typeof profileSchema>;

export const BLANK_ADDRESS: AddressFormValues = {
  label: "Home",
  line1: "",
  line2: "",
  city: "",
  state: "",
  pincode: "",
};
