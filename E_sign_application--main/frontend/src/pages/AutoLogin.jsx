import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import api from "../services/api";

function AutoLogin() {
    const navigate = useNavigate();
    const { setUser } = useAuth();

    useEffect(() => {
        const loginUser = async () => {
            const params = new URLSearchParams(window.location.search);
            const jwtToken = params.get("jwt");
            const accessToken = params.get("accessToken");
            const docId = params.get("docId");
            const signerEmail = params.get("email");

            if (!jwtToken) {
                navigate("/");
                return;
            }

            try {
                // Save token
                localStorage.setItem("token", jwtToken);
                localStorage.setItem("accessToken", accessToken);

                // Fetch user profile
                const userData = await api.get("/auth/profile");

                // Update auth context
                setUser(userData);

                // Go dashboard
                if (docId) {
                    navigate(`/prepare?id=${docId}&email=${signerEmail}`);
                } else {
                    navigate("/dashboard");
                }

            } catch (error) {
                console.error("Auto login failed:", error);
                localStorage.removeItem("token");
                navigate("/");
            }
        };

        loginUser();
    }, [navigate, setUser]);

    return (
        <div
            style={{
                minHeight: "100vh",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                fontSize: "20px"
            }}
        >
            Logging you in...
        </div>
    );
}

export default AutoLogin;