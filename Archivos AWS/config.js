/**
 * Configuración del Sistema GPS Avanzado
 * Este archivo contiene todas las configuraciones y utilidades del sistema
 */

// Configuración principal
const CONFIG = {
    // URLs del servidor
    SERVER: {
        BASE_URL: 'http://3.144.163.34/',
        UPDATE_ENDPOINT: 'update.php',
        GEOCODE_ENDPOINT: 'geocode.php',
        COORDS_FILE: 'coords.json'
    },
    
    // Configuración del mapa
    MAP: {
        DEFAULT_CENTER: [-13.532, -71.9675], // Cusco, Perú
        DEFAULT_ZOOM: 15,
        MAX_ZOOM: 19,
        UPDATE_INTERVAL: 5000, // 5 segundos
        ROUTE_COLOR: '#ff4444',
        ACTIVE_USER_COLOR: '#4CAF50',
        INACTIVE_USER_COLOR: '#FF5722'
    },
    
    // Configuración de usuarios
    USERS: {
        ACTIVE_THRESHOLD: 300, // 5 minutos en segundos
        MAX_POSITIONS: 1000,
        CLEANUP_HOURS: 24
    },
    
    // Configuración de búsqueda
    SEARCH: {
        MAX_RESULTS: 10,
        MIN_QUERY_LENGTH: 3,
        DEBOUNCE_DELAY: 500
    }
};

// Utilidades del sistema
const Utils = {
    /**
     * Formatear timestamp a fecha legible
     */
    formatDateTime: (timestamp) => {
        if (!timestamp) return 'N/A';
        const date = new Date(timestamp * 1000);
        return date.toLocaleString('es-PE', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
    },
    
    /**
     * Calcular distancia entre dos puntos (Haversine formula)
     */
    calculateDistance: (lat1, lon1, lat2, lon2) => {
        const R = 6371; // Radio de la Tierra en km
        const dLat = Utils.toRadians(lat2 - lat1);
        const dLon = Utils.toRadians(lon2 - lon1);
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  Math.cos(Utils.toRadians(lat1)) * Math.cos(Utils.toRadians(lat2)) *
                  Math.sin(dLon/2) * Math.sin(dLon/2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        return R * c; // Distancia en km
    },
    
    /**
     * Convertir grados a radianes
     */
    toRadians: (degrees) => {
        return degrees * (Math.PI / 180);
    },
    
    /**
     * Determinar si un usuario está activo
     */
    isUserActive: (lastTimestamp) => {
        const now = Math.floor(Date.now() / 1000);
        return (now - lastTimestamp) < CONFIG.USERS.ACTIVE_THRESHOLD;
    },
    
    /**
     * Formatear velocidad
     */
    formatSpeed: (speedMs) => {
        const kmh = speedMs * 3.6;
        return {
            ms: parseFloat(speedMs.toFixed(2)),
            kmh: parseFloat(kmh.toFixed(2)),
            formatted: `${kmh.toFixed(1)} km/h`
        };
    },
    
    /**
     * Extraer información de velocidad desde el mensaje
     */
    parseSpeedFromMessage: (message) => {
        const speedMatch = message.match(/Velocidad:\s*([\d.]+)\s*m\/s/);
        const accelMatch = message.match(/Aceleración:\s*([\d.]+)\s*m\/s²/);
        
        return {
            speed: speedMatch ? parseFloat(speedMatch[1]) : 0,
            acceleration: accelMatch ? parseFloat(accelMatch[1]) : 0
        };
    },
    
    /**
     * Debounce function para optimizar búsquedas
     */
    debounce: (func, wait) => {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    },
    
    /**
     * Mostrar notificación toast
     */
    showToast: (message, type = 'info', duration = 3000) => {
        // Crear elemento toast si no existe
        let toastContainer = document.getElementById('toast-container');
        if (!toastContainer) {
            toastContainer = document.createElement('div');
            toastContainer.id = 'toast-container';
            toastContainer.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 10000;
                pointer-events: none;
            `;
            document.body.appendChild(toastContainer);
        }
        
        const toast = document.createElement('div');
        const colors = {
            info: '#2196F3',
            success: '#4CAF50',
            warning: '#FF9800',
            error: '#f44336'
        };
        
        toast.style.cssText = `
            background: ${colors[type] || colors.info};
            color: white;
            padding: 12px 20px;
            border-radius: 6px;
            margin-bottom: 10px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.2);
            transform: translateX(100%);
            transition: transform 0.3s ease;
            pointer-events: auto;
            max-width: 300px;
            word-wrap: break-word;
        `;
        
        toast.textContent = message;
        toastContainer.appendChild(toast);
        
        // Animación de entrada
        setTimeout(() => {
            toast.style.transform = 'translateX(0)';
        }, 10);
        
        // Animación de salida
        setTimeout(() => {
            toast.style.transform = 'translateX(100%)';
            setTimeout(() => {
                if (toast.parentNode) {
                    toast.parentNode.removeChild(toast);
                }
            }, 300);
        }, duration);
    }
};

// API helpers
const API = {
    /**
     * Realizar geocodificación inversa
     */
    reverseGeocode: async (lat, lon) => {
        try {
            const response = await fetch(
                `${CONFIG.SERVER.BASE_URL}${CONFIG.SERVER.GEOCODE_ENDPOINT}?action=reverse&lat=${lat}&lon=${lon}`
            );
            return await response.json();
        } catch (error) {
            console.error('Error en geocodificación inversa:', error);
            return { error: 'Error de conexión' };
        }
    },
    
    /**
     * Buscar lugares
     */
    searchPlaces: async (query, limit = CONFIG.SEARCH.MAX_RESULTS) => {
        try {
            const response = await fetch(
                `${CONFIG.SERVER.BASE_URL}${CONFIG.SERVER.GEOCODE_ENDPOINT}?action=search&q=${encodeURIComponent(query)}&limit=${limit}`
            );
            return await response.json();
        } catch (error) {
            console.error('Error en búsqueda:', error);
            return { error: 'Error de conexión' };
        }
    },
    
    /**
     * Calcular ruta
     */
    calculateRoute: async (startLat, startLon, endLat, endLon) => {
        try {
            const start = `${startLon},${startLat}`;
            const end = `${endLon},${endLat}`;
            const response = await fetch(
                `${CONFIG.SERVER.BASE_URL}${CONFIG.SERVER.GEOCODE_ENDPOINT}?action=route&start=${start}&end=${end}`
            );
            return await response.json();
        } catch (error) {
            console.error('Error calculando ruta:', error);
            return { error: 'Error de conexión' };
        }
    },
    
    /**
     * Cargar coordenadas de usuarios
     */
    loadUserCoords: async () => {
        try {
            const response = await fetch(
                `${CONFIG.SERVER.BASE_URL}${CONFIG.SERVER.COORDS_FILE}?nocache=${Date.now()}`
            );
            return await response.json();
        } catch (error) {
            console.error('Error cargando coordenadas:', error);
            return {};
        }
    }
};

// Gestión de estadísticas
const Stats = {
    /**
     * Calcular estadísticas de usuario
     */
    calculateUserStats: (positions) => {
        if (!positions || positions.length === 0) {
            return {
                totalDistance: 0,
                averageSpeed: 0,
                maxSpeed: 0,
                totalTime: 0,
                pointCount: 0
            };
        }
        
        let totalDistance = 0;
        let totalSpeed = 0;
        let maxSpeed = 0;
        let speedCount = 0;
        
        for (let i = 1; i < positions.length; i++) {
            const prev = positions[i - 1];
            const curr = positions[i];
            
            // Calcular distancia entre puntos
            const distance = Utils.calculateDistance(
                prev.lat, prev.lon,
                curr.lat, curr.lon
            );
            totalDistance += distance;
            
            // Extraer velocidad del mensaje
            if (curr.msg) {
                const speedData = Utils.parseSpeedFromMessage(curr.msg);
                if (speedData.speed > 0) {
                    totalSpeed += speedData.speed;
                    maxSpeed = Math.max(maxSpeed, speedData.speed);
                    speedCount++;
                }
            }
        }
        
        const firstTime = positions[0].timestamp || 0;
        const lastTime = positions[positions.length - 1].timestamp || 0;
        const totalTime = lastTime - firstTime;
        
        return {
            totalDistance: parseFloat(totalDistance.toFixed(3)), // km
            averageSpeed: speedCount > 0 ? parseFloat((totalSpeed / speedCount).toFixed(2)) : 0, // m/s
            maxSpeed: parseFloat(maxSpeed.toFixed(2)), // m/s
            totalTime: totalTime, // segundos
            pointCount: positions.length,
            timeFormatted: Utils.formatDuration(totalTime)
        };
    },
    
    /**
     * Obtener estadísticas globales del sistema
     */
    getGlobalStats: (userData) => {
        let totalUsers = 0;
        let activeUsers = 0;
        let totalPositions = 0;
        let totalDistance = 0;
        
        const now = Math.floor(Date.now() / 1000);
        
        for (const [user, data] of Object.entries(userData)) {
            totalUsers++;
            const positions = data.positions || [];
            totalPositions += positions.length;
            
            if (positions.length > 0) {
                const lastPosition = positions[positions.length - 1];
                const lastTime = lastPosition.timestamp || 0;
                
                if (Utils.isUserActive(lastTime)) {
                    activeUsers++;
                }
                
                // Calcular distancia total del usuario
                const userStats = Stats.calculateUserStats(positions);
                totalDistance += userStats.totalDistance;
            }
        }
        
        return {
            totalUsers,
            activeUsers,
            totalPositions,
            totalDistance: parseFloat(totalDistance.toFixed(2)),
            averagePositionsPerUser: totalUsers > 0 ? Math.round(totalPositions / totalUsers) : 0
        };
    }
};

// Gestión de almacenamiento local
const Storage = {
    /**
     * Guardar configuración en localStorage
     */
    saveConfig: (key, value) => {
        try {
            localStorage.setItem(`gps_system_${key}`, JSON.stringify(value));
        } catch (error) {
            console.warn('No se pudo guardar en localStorage:', error);
        }
    },
    
    /**
     * Cargar configuración desde localStorage
     */
    loadConfig: (key, defaultValue = null) => {
        try {
            const item = localStorage.getItem(`gps_system_${key}`);
            return item ? JSON.parse(item) : defaultValue;
        } catch (error) {
            console.warn('No se pudo cargar desde localStorage:', error);
            return defaultValue;
        }
    },
    
    /**
     * Guardar historial de búsquedas
     */
    saveSearchHistory: (query) => {
        const history = Storage.loadConfig('search_history', []);
        
        // Evitar duplicados
        const filtered = history.filter(item => item.query !== query);
        filtered.unshift({
            query,
            timestamp: Date.now()
        });
        
        // Mantener solo los últimos 20
        const trimmed = filtered.slice(0, 20);
        Storage.saveConfig('search_history', trimmed);
    },
    
    /**
     * Obtener historial de búsquedas
     */
    getSearchHistory: () => {
        return Storage.loadConfig('search_history', []);
    }
};

// Validadores
const Validators = {
    /**
     * Validar coordenadas
     */
    isValidCoordinate: (lat, lon) => {
        return (
            typeof lat === 'number' && 
            typeof lon === 'number' &&
            lat >= -90 && lat <= 90 &&
            lon >= -180 && lon <= 180
        );
    },
    
    /**
     * Validar query de búsqueda
     */
    isValidSearchQuery: (query) => {
        return (
            typeof query === 'string' &&
            query.trim().length >= CONFIG.SEARCH.MIN_QUERY_LENGTH
        );
    },
    
    /**
     * Validar nombre de usuario
     */
    isValidUsername: (username) => {
        return (
            typeof username === 'string' &&
            username.trim().length > 0 &&
            username.length <= 50 &&
            /^[a-zA-Z0-9_\-\s]+$/.test(username)
        );
    }
};

// Funciones de utilidad para el DOM
const DOM = {
    /**
     * Crear elemento con atributos
     */
    createElement: (tag, attributes = {}, textContent = '') => {
        const element = document.createElement(tag);
        
        Object.keys(attributes).forEach(key => {
            if (key === 'style' && typeof attributes[key] === 'object') {
                Object.assign(element.style, attributes[key]);
            } else {
                element.setAttribute(key, attributes[key]);
            }
        });
        
        if (textContent) {
            element.textContent = textContent;
        }
        
        return element;
    },
    
    /**
     * Mostrar/ocultar elemento con animación
     */
    toggleElement: (element, show, duration = 300) => {
        if (show) {
            element.style.display = 'block';
            element.style.opacity = '0';
            element.style.transition = `opacity ${duration}ms ease`;
            
            setTimeout(() => {
                element.style.opacity = '1';
            }, 10);
        } else {
            element.style.transition = `opacity ${duration}ms ease`;
            element.style.opacity = '0';
            
            setTimeout(() => {
                element.style.display = 'none';
            }, duration);
        }
    },
    
    /**
     * Scroll suave a elemento
     */
    scrollToElement: (element, offset = 0) => {
        const elementPosition = element.getBoundingClientRect().top + window.pageYOffset;
        const offsetPosition = elementPosition - offset;
        
        window.scrollTo({
            top: offsetPosition,
            behavior: 'smooth'
        });
    }
};

// Event handlers reutilizables
const EventHandlers = {
    /**
     * Handler para errores de red
     */
    handleNetworkError: (error, context = '') => {
        console.error(`Error de red ${context}:`, error);
        Utils.showToast(`Error de conexión ${context}`, 'error');
    },
    
    /**
     * Handler para errores de geolocalización
     */
    handleGeolocationError: (error) => {
        let message = 'Error de geolocalización';
        
        switch(error.code) {
            case error.PERMISSION_DENIED:
                message = 'Permiso de ubicación denegado';
                break;
            case error.POSITION_UNAVAILABLE:
                message = 'Ubicación no disponible';
                break;
            case error.TIMEOUT:
                message = 'Tiempo de espera agotado';
                break;
        }
        
        Utils.showToast(message, 'error');
    }
};

// Formatters
const Formatters = {
    /**
     * Formatear duración en texto legible
     */
    formatDuration: (seconds) => {
        if (seconds < 60) {
            return `${Math.round(seconds)}s`;
        } else if (seconds < 3600) {
            const minutes = Math.floor(seconds / 60);
            const remainingSeconds = Math.round(seconds % 60);
            return `${minutes}m ${remainingSeconds}s`;
        } else {
            const hours = Math.floor(seconds / 3600);
            const minutes = Math.floor((seconds % 3600) / 60);
            return `${hours}h ${minutes}m`;
        }
    },
    
    /**
     * Formatear distancia
     */
    formatDistance: (meters) => {
        if (meters < 1000) {
            return `${Math.round(meters)}m`;
        } else {
            return `${(meters / 1000).toFixed(1)}km`;
        }
    },
    
    /**
     * Formatear coordenadas para mostrar
     */
    formatCoordinates: (lat, lon, precision = 6) => {
        return `${lat.toFixed(precision)}, ${lon.toFixed(precision)}`;
    }
};

// Exportar para uso global
if (typeof window !== 'undefined') {
    window.CONFIG = CONFIG;
    window.Utils = Utils;
    window.API = API;
    window.Stats = Stats;
    window.Storage = Storage;
    window.Validators = Validators;
    window.DOM = DOM;
    window.EventHandlers = EventHandlers;
    window.Formatters = Formatters;
}

// Para uso en Node.js (si es necesario)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        CONFIG,
        Utils,
        API,
        Stats,
        Storage,
        Validators,
        DOM,
        EventHandlers,
        Formatters
    };
}