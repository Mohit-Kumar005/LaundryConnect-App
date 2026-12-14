/** Client-side loader for the Razorpay Checkout script. */

export interface RazorpayCheckoutResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description?: string;
  order_id: string;
  handler: (response: RazorpayCheckoutResponse) => void;
  prefill?: { email?: string; contact?: string; name?: string };
  modal?: { ondismiss?: () => void };
  theme?: { color?: string };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open: () => void };
  }
}

let loading: Promise<void> | null = null;

export function loadRazorpayScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(
      new Error("Razorpay Checkout can only be loaded in the browser.")
    );
  }

  if (window.Razorpay) {
    return Promise.resolve();
  }

  if (loading) return loading;

  loading = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );

    const script = existingScript ?? document.createElement("script");

    const onLoad = () => {
      cleanup();

      if (window.Razorpay) {
        resolve();
      } else {
        loading = null;
        reject(
          new Error(
            "Razorpay script loaded, but Checkout did not initialize. Refresh and try again."
          )
        );
      }
    };

    const onError = () => {
      cleanup();
      loading = null;
      reject(
        new Error(
          "Could not load Razorpay Checkout. Check your connection or browser extensions and try again."
        )
      );
    };

    const cleanup = () => {
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
    };

    script.addEventListener("load", onLoad);
    script.addEventListener("error", onError);

    if (!existingScript) {
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      document.body.appendChild(script);
    } else if (script.dataset["loaded"] === "true") {
      onLoad();
    }
  });

  return loading;
}
