<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

$file = "coords.json";

// Inicializar datos
if(file_exists($file)) {
    $data = json_decode(file_get_contents($file), true);
    if(!$data) $data = [];
} else {
    $data = [];
}

// Obtener parámetros
$user = $_GET["user"] ?? null;
$lat = $_GET["lat"] ?? null;
$lon = $_GET["lon"] ?? null;
$msg = $_GET["msg"] ?? null;
$delete = $_GET["delete"] ?? null;

// Función para limpiar posiciones antiguas (más de 24 horas)
function cleanOldPositions(&$userData) {
    if(!isset($userData["positions"])) return;
    
    $cutoffTime = time() - (24 * 60 * 60); // 24 horas atrás
    $userData["positions"] = array_filter($userData["positions"], function($pos) use ($cutoffTime) {
        return isset($pos["timestamp"]) && $pos["timestamp"] > $cutoffTime;
    });
    
    // Reindexar el array
    $userData["positions"] = array_values($userData["positions"]);
}

if($user){
    if($delete == "1"){
        // Eliminar usuario
        if(isset($data[$user])) {
            unset($data[$user]);
            echo json_encode(["status" => "success", "message" => "Usuario $user eliminado"]);
        } else {
            echo json_encode(["status" => "warning", "message" => "Usuario $user no encontrado"]);
        }
    } elseif($lat && $lon) {
        // Agregar nueva posición
        if(!isset($data[$user])) {
            $data[$user] = [
                "positions" => [],
                "created_at" => date('Y-m-d H:i:s'),
                "last_update" => date('Y-m-d H:i:s')
            ];
        }
        
        // Limpiar posiciones antiguas
        cleanOldPositions($data[$user]);
        
        $last = end($data[$user]["positions"]);
        $newLat = floatval($lat);
        $newLon = floatval($lon);
        
        // Solo agregar si la posición es diferente o han pasado más de 30 segundos
        $shouldAdd = false;
        if(!$last) {
            $shouldAdd = true;
        } else {
            $latDiff = abs($last["lat"] - $newLat);
            $lonDiff = abs($last["lon"] - $newLon);
            $timeDiff = time() - ($last["timestamp"] ?? 0);
            
            // Agregar si hay movimiento significativo (>5 metros aprox) o han pasado 30+ segundos
            if($latDiff > 0.00005 || $lonDiff > 0.00005 || $timeDiff > 30) {
                $shouldAdd = true;
            }
        }
        
        if($shouldAdd) {
            $newPosition = [
                "lat" => $newLat,
                "lon" => $newLon,
                "msg" => $msg ?? "",
                "timestamp" => time(),
                "datetime" => date('Y-m-d H:i:s')
            ];
            
            $data[$user]["positions"][] = $newPosition;
            $data[$user]["last_update"] = date('Y-m-d H:i:s');
            
            // Mantener solo las últimas 1000 posiciones por usuario
            if(count($data[$user]["positions"]) > 1000) {
                $data[$user]["positions"] = array_slice($data[$user]["positions"], -1000);
            }
            
            echo json_encode(["status" => "success", "message" => "Posición actualizada", "user" => $user]);
        } else {
            echo json_encode(["status" => "ignored", "message" => "Posición duplicada ignorada"]);
        }
    } else {
        echo json_encode(["status" => "error", "message" => "Faltan coordenadas lat/lon"]);
    }
    
    // Guardar datos actualizados
    if(file_put_contents($file, json_encode($data, JSON_PRETTY_PRINT)) === false) {
        echo json_encode(["status" => "error", "message" => "Error escribiendo archivo"]);
    }
    
} else {
    echo json_encode(["status" => "error", "message" => "Falta parámetro user"]);
}

// Agregar información de debug en desarrollo
if(isset($_GET["debug"]) && $_GET["debug"] == "1") {
    $debugInfo = [
        "total_users" => count($data),
        "file_size" => file_exists($file) ? filesize($file) : 0,
        "server_time" => date('Y-m-d H:i:s'),
        "parameters" => $_GET
    ];
    echo "\n<!-- Debug Info: " . json_encode($debugInfo) . " -->";
}
?>