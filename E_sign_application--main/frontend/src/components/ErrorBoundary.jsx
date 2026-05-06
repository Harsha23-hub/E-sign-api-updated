
import React from 'react';
import { AlertTriangle } from 'lucide-react';

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, errorInfo: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, errorInfo) {
        console.error("Uncaught error:", error, errorInfo);
        this.setState({ errorInfo });
    }

    render() {
        if (this.state.hasError) {
            return (
                <div style={{
                    height: '100vh',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '20px',
                    textAlign: 'center',
                    background: '#f8fafc'
                }}>
                    <div style={{
                        background: '#fee2e2',
                        padding: '20px',
                        borderRadius: '12px',
                        border: '1px solid #fecaca',
                        maxWidth: '600px',
                        width: '100%'
                    }}>
                        <AlertTriangle size={48} color="#dc2626" style={{ marginBottom: '16px' }} />
                        <h2 style={{ color: '#991b1b', marginBottom: '8px' }}>Something went wrong.</h2>
                        <p style={{ color: '#7f1d1d', marginBottom: '16px' }}>
                            The application encountered an unexpected error.
                        </p>
                        <details style={{ whiteSpace: 'pre-wrap', textAlign: 'left', background: 'rgba(255,255,255,0.5)', padding: '10px', borderRadius: '8px', fontSize: '0.85rem', color: '#b91c1c' }}>
                            {this.state.error && this.state.error.toString()}
                            <br />
                            {this.state.errorInfo && this.state.errorInfo.componentStack}
                        </details>
                        <button
                            onClick={() => window.location.reload()}
                            style={{
                                marginTop: '20px',
                                padding: '10px 20px',
                                background: '#dc2626',
                                color: 'white',
                                border: 'none',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                fontWeight: 'bold'
                            }}
                        >
                            Reload Page
                        </button>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
