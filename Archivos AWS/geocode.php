<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

/**
 * Servicio de geocodificación para obtener direcciones desde coordenadas
 * y buscar lugares usando la API de Nominatim de OpenStreetMap
 */

$action = $_GET['action'] ?? '';

switch($action) {
    case 'reverse':
        // Geocodificación inversa: coordenadas -> dirección
        $lat = $_GET['lat'] ?? null;
        $lon = $_GET['lon'] ?? null;
        
        if (!$lat || !$lon) {
            echo json_encode(['error' => 'Faltan coordenadas lat/lon']);
            exit;
        }
        
        $url = "https://nominatim.openstreetmap.org/reverse?format=json&lat={$lat}&lon={$lon}&addressdetails=1";
        reverseGeocode($url);
        break;
        
    case 'search':
        // Búsqueda de lugares
        $query = $_GET['q'] ?? '';
        $limit = $_GET['limit'] ?? 10;
        
        if (!$query) {
            echo json_encode(['error' => 'Falta parámetro de búsqueda']);
            exit;
        }
        
        $url = "https://nominatim.openstreetmap.org/search?format=json&q=" . urlencode($query) . "&limit={$limit}&addressdetails=1";
        searchPlaces($url);
        break;
        
    case 'route':
        // Calcular ruta básica (usando OSRM)
        $start = $_GET['start'] ?? '';
        $end = $_GET['end'] ?? '';
        
        if (!$start || !$end) {
            echo json_encode(['error' => 'Faltan coordenadas de inicio y fin']);
            exit;
        }
        
        calculateRoute($start, $end);
        break;
        
    default:
        echo json_encode([
            'error' => 'Acción no válida',
            'available_actions' => [
                'reverse' => 'Geocodificación inversa (lat, lon -> dirección)',
                'search' => 'Búsqueda de lugares (q -> coordenadas)',
                'route' => 'Cálculo de ruta (start, end -> ruta)'
            ]
        ]);
}

function reverseGeocode($url) {
    $context = stream_context_create([
        'http' => [
            'header' => "User-Agent: Sistema GPS Avanzado\r\n",
            'timeout' => 10
        ]
    ]);
    
    $response = @file_get_contents($url, false, $context);
    
    if ($response === false) {
        echo json_encode(['error' => 'Error conectando con el servicio de geocodificación']);
        return;
    }
    
    $data = json_decode($response, true);
    
    if (!$data) {
        echo json_encode(['error' => 'No se encontró dirección para estas coordenadas']);
        return;
    }
    
    // Formatear respuesta
    $address = $data['address'] ?? [];
    $formatted = [
        'display_name' => $data['display_name'] ?? 'Dirección no disponible',
        'address' => [
            'house_number' => $address['house_number'] ?? '',
            'road' => $address['road'] ?? '',
            'neighbourhood' => $address['neighbourhood'] ?? '',
            'city' => $address['city'] ?? $address['town'] ?? $address['village'] ?? '',
            'state' => $address['state'] ?? '',
            'country' => $address['country'] ?? '',
            'postcode' => $address['postcode'] ?? ''
        ],
        'coordinates' => [
            'lat' => floatval($data['lat']),
            'lon' => floatval($data['lon'])
        ]
    ];
    
    echo json_encode($formatted);
}

function searchPlaces($url) {
    $context = stream_context_create([
        'http' => [
            'header' => "User-Agent: Sistema GPS Avanzado\r\n",
            'timeout' => 10
        ]
    ]);
    
    $response = @file_get_contents($url, false, $context);
    
    if ($response === false) {
        echo json_encode(['error' => 'Error conectando con el servicio de búsqueda']);
        return;
    }
    
    $data = json_decode($response, true);
    
    if (!$data || empty($data)) {
        echo json_encode(['results' => [], 'count' => 0]);
        return;
    }
    
    // Formatear resultados
    $results = [];
    foreach ($data as $place) {
        $results[] = [
            'name' => $place['name'] ?? 'Sin nombre',
            'display_name' => $place['display_name'],
            'lat' => floatval($place['lat']),
            'lon' => floatval($place['lon']),
            'type' => $place['type'] ?? 'unknown',
            'importance' => floatval($place['importance'] ?? 0),
            'address' => $place['address'] ?? []
        ];
    }
    
    // Ordenar por importancia
    usort($results, function($a, $b) {
        return $b['importance'] <=> $a['importance'];
    });
    
    echo json_encode([
        'results' => $results,
        'count' => count($results)
    ]);
}

function calculateRoute($start, $end) {
    // Usar OSRM (Open Source Routing Machine) para calcular rutas
    $osrmUrl = "http://router.project-osrm.org/route/v1/driving/{$start};{$end}?overview=full&geometries=geojson";
    
    $context = stream_context_create([
        'http' => [
            'header' => "User-Agent: Sistema GPS Avanzado\r\n",
            'timeout' => 15
        ]
    ]);
    
    $response = @file_get_contents($osrmUrl, false, $context);
    
    if ($response === false) {
        echo json_encode(['error' => 'Error calculando ruta']);
        return;
    }
    
    $data = json_decode($response, true);
    
    if (!$data || $data['code'] !== 'Ok') {
        echo json_encode(['error' => 'No se pudo calcular la ruta']);
        return;
    }
    
    $route = $data['routes'][0] ?? null;
    if (!$route) {
        echo json_encode(['error' => 'Ruta no encontrada']);
        return;
    }
    
    // Formatear respuesta
    $result = [
        'distance' => $route['distance'], // metros
        'duration' => $route['duration'], // segundos
        'geometry' => $route['geometry'],
        'legs' => $route['legs'] ?? [],
        'summary' => [
            'distance_km' => round($route['distance'] / 1000, 2),
            'duration_minutes' => round($route['duration'] / 60, 1),
            'duration_formatted' => formatDuration($route['duration'])
        ]
    ];
    
    echo json_encode($result);
}

function formatDuration($seconds) {
    $hours = floor($seconds / 3600);
    $minutes = floor(($seconds % 3600) / 60);
    
    if ($hours > 0) {
        return "{$hours}h {$minutes}m";
    } else {
        return "{$minutes}m";
    }
}

// Log de solicitudes (opcional, para debugging)
if (isset($_GET['debug']) && $_GET['debug'] == '1') {
    error_log("Geocode request: " . json_encode($_GET));
}
?>