import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
// Self-hosted variable font: no render-blocking request to Google Fonts.
import "@fontsource-variable/inter";
import "./index.css";
import App from "./App.jsx";
import { AuthProvider } from "./auth.jsx";
import { ToastProvider } from "./toast.jsx";
import { WishlistProvider } from "./wishlists.jsx";
import { UnreadProvider } from "./inbox.jsx";

createRoot(document.getElementById("root")).render(
    <StrictMode>
        <BrowserRouter>
            <AuthProvider>
                <ToastProvider>
                    <WishlistProvider>
                        <UnreadProvider>
                            <App />
                        </UnreadProvider>
                    </WishlistProvider>
                </ToastProvider>
            </AuthProvider>
        </BrowserRouter>
    </StrictMode>
);
