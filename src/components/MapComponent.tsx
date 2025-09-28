import React, { useEffect, useState, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, Polyline } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default markers in react-leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Custom icons
const currentLocationIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  shadowSize: [41, 41]
});

const selectedLocationIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-green.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  shadowSize: [41, 41]
});

interface MapComponentProps {
  className?: string;
}

interface Location {
  id: number;
  name: string;
  position: [number, number];
  details: string;
}

interface CurrentLocation {
  lat: number;
  lng: number;
}

// Calculate distance between two points using Haversine formula
const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371; // Radius of the Earth in kilometers
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  const distance = R * c; // Distance in kilometers
  return distance;
};

// Component to handle map clicks
const MapClickHandler: React.FC<{
  onLocationSelect: (lat: number, lng: number) => void;
}> = ({ onLocationSelect }) => {
  useMapEvents({
    click: (e) => {
      const { lat, lng } = e.latlng;
      onLocationSelect(lat, lng);
    },
  });
  return null;
};

export const MapComponent: React.FC<MapComponentProps> = ({ className = "" }) => {
  const [currentLocation, setCurrentLocation] = useState<CurrentLocation | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<[number, number] | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [isLoadingLocation, setIsLoadingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [showManualLocation, setShowManualLocation] = useState(false);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');

  // No predefined locations - only current location and selected points

  // Get current location
  useEffect(() => {
    console.log('=== GEOLOCATION DEBUG START ===');
    console.log('Attempting to get location...');
    console.log('Navigator geolocation available:', !!navigator.geolocation);
    console.log('User agent:', navigator.userAgent);
    
    if (!navigator.geolocation) {
      console.error('Geolocation not supported');
      setLocationError('Geolocation is not supported by this browser.');
      return;
    }

    // Check if we're on HTTPS or localhost
    const isSecureContext = window.isSecureContext || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    console.log('Secure context:', isSecureContext);
    console.log('Current URL:', window.location.href);
    console.log('Protocol:', window.location.protocol);

    if (!isSecureContext) {
      console.error('Not secure context');
      setLocationError('Geolocation requires HTTPS or localhost. Please use HTTPS or try the manual location option.');
      return;
    }

    // Check permissions API if available
    if (navigator.permissions) {
      navigator.permissions.query({ name: 'geolocation' as PermissionName }).then((result) => {
        console.log('Permission state:', result.state);
        if (result.state === 'denied') {
          setLocationError('Location permission denied. Please enable it in browser settings.');
          return;
        }
      }).catch((err) => {
        console.log('Permission query failed:', err);
      });
    }

    setIsLoadingLocation(true);
    setLocationError(null);

    // Try with different options
    const options = {
      enableHighAccuracy: false, // Try with false first
      timeout: 10000,
      maximumAge: 60000 // Allow 1 minute old location
    };

    console.log('Calling getCurrentPosition with options:', options);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        console.log('✅ Location obtained successfully!');
        console.log('Coordinates:', position.coords);
        console.log('Accuracy:', position.coords.accuracy);
        console.log('Timestamp:', new Date(position.timestamp));
        
        setCurrentLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude
        });
        setIsLoadingLocation(false);
        setLocationError(null);
      },
      (error) => {
        console.error('❌ Geolocation failed:');
        console.error('- Code:', error.code);
        console.error('- Message:', error.message);
        console.error('- Full error object:', error);
        
        // Try with different options if first attempt fails
        if (error.code === 3) { // Timeout
          console.log('Retrying with different options...');
          const retryOptions = {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 0
          };
          
          navigator.geolocation.getCurrentPosition(
            (position) => {
              console.log('✅ Retry successful!');
              setCurrentLocation({
                lat: position.coords.latitude,
                lng: position.coords.longitude
              });
              setIsLoadingLocation(false);
              setLocationError(null);
            },
            (retryError) => {
              console.error('❌ Retry also failed:', retryError);
              setLocationError(`Location failed after retry. Code: ${retryError.code}. Please use manual location.`);
              setIsLoadingLocation(false);
            },
            retryOptions
          );
          return;
        }
        
        let errorMessage = 'Unable to get your location. ';
        
        switch(error.code) {
          case 1: // PERMISSION_DENIED
            errorMessage += 'Permission denied. Please check browser settings and refresh.';
            break;
          case 2: // POSITION_UNAVAILABLE
            errorMessage += 'Location unavailable. Check GPS/WiFi and try manual location.';
            break;
          case 3: // TIMEOUT
            errorMessage += 'Request timed out. Please try manual location.';
            break;
          default:
            errorMessage += `Error ${error.code}: ${error.message}`;
            break;
        }
        
        setLocationError(errorMessage);
        setIsLoadingLocation(false);
      },
      options
    );
    
    console.log('=== GEOLOCATION DEBUG END ===');
  }, []);

  // Calculate distance when location or selected point changes
  useEffect(() => {
    if (currentLocation && selectedLocation) {
      const dist = calculateDistance(
        currentLocation.lat,
        currentLocation.lng,
        selectedLocation[0],
        selectedLocation[1]
      );
      setDistance(dist);
    }
  }, [currentLocation, selectedLocation]);

  const handleLocationSelect = (lat: number, lng: number) => {
    setSelectedLocation([lat, lng]);
  };

  // Create path coordinates for the line between current and selected location
  const getPathCoordinates = (): [number, number][] => {
    if (currentLocation && selectedLocation) {
      return [
        [currentLocation.lat, currentLocation.lng],
        [selectedLocation[0], selectedLocation[1]]
      ];
    }
    return [];
  };

  const requestLocation = () => {
    console.log('Manual location request...');
    setIsLoadingLocation(true);
    setLocationError(null);

    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by this browser.');
      setIsLoadingLocation(false);
      return;
    }

    const options = {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0
    };

    navigator.geolocation.getCurrentPosition(
      (position) => {
        console.log('Manual location obtained:', position.coords);
        setCurrentLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude
        });
        setIsLoadingLocation(false);
        setLocationError(null);
      },
      (error) => {
        console.error('Manual geolocation error:', error);
        console.error('Manual error code:', error.code);
        console.error('Manual error message:', error.message);
        
        let errorMessage = 'Unable to get your location. ';
        
        switch(error.code) {
          case error.PERMISSION_DENIED:
            errorMessage += 'Please allow location access in your browser settings and try again.';
            break;
          case error.POSITION_UNAVAILABLE:
            errorMessage += 'Location information is unavailable.';
            break;
          case error.TIMEOUT:
            errorMessage += 'Location request timed out. Please try again.';
            break;
          default:
            errorMessage += `Unknown error (Code: ${error.code}). ${error.message}`;
            break;
        }
        
        setLocationError(errorMessage);
        setIsLoadingLocation(false);
      },
      options
    );
  };

  const setManualLocation = () => {
    const lat = parseFloat(manualLat);
    const lng = parseFloat(manualLng);
    
    if (isNaN(lat) || isNaN(lng)) {
      setLocationError('Please enter valid latitude and longitude values.');
      return;
    }
    
    if (lat < -90 || lat > 90) {
      setLocationError('Latitude must be between -90 and 90.');
      return;
    }
    
    if (lng < -180 || lng > 180) {
      setLocationError('Longitude must be between -180 and 180.');
      return;
    }
    
    setCurrentLocation({ lat, lng });
    setLocationError(null);
    setShowManualLocation(false);
    setManualLat('');
    setManualLng('');
  };

  return (
    <div className={`w-full h-full ${className}`}>
      {/* Distance Display */}
      {distance !== null && (
        <div className="absolute top-4 right-4 z-[1000] bg-neutral-800/90 backdrop-blur-sm text-white p-4 rounded-lg border border-neutral-700 min-w-[200px]">
          <div className="text-sm text-gray-400 mb-1">Distance to destination:</div>
          <div className="text-2xl font-bold text-[#f2561f] mb-2">
            {distance.toFixed(2)} km
          </div>
          <div className="text-xs text-gray-500">
            Straight line distance
          </div>
        </div>
      )}

      {/* Instructions */}
      {currentLocation && !selectedLocation && (
        <div className="absolute bottom-4 left-4 right-4 z-[1000] bg-neutral-800/90 backdrop-blur-sm text-white p-3 rounded-lg border border-neutral-700 text-center">
          <div className="text-sm text-gray-300">
            📍 Click anywhere on the map to select your destination
          </div>
        </div>
      )}

      {/* Location Status */}
      <div className="absolute top-4 left-4 z-[1000] bg-neutral-800/90 backdrop-blur-sm text-white p-3 rounded-lg border border-neutral-700 max-w-xs">
        {isLoadingLocation && (
          <div className="text-sm text-gray-400 flex items-center">
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-[#f2561f] mr-2"></div>
            Getting your location...
          </div>
        )}
        {locationError && (
          <div className="space-y-2">
            <div className="text-sm text-red-400">{locationError}</div>
            <div className="flex space-x-2">
              <button 
                onClick={requestLocation}
                className="text-xs bg-[#f2561f] hover:bg-[#d94a1a] text-white px-2 py-1 rounded transition-colors"
              >
                Try Again
              </button>
              <button 
                onClick={() => setShowManualLocation(true)}
                className="text-xs bg-neutral-700 hover:bg-neutral-600 text-white px-2 py-1 rounded transition-colors"
              >
                Set Manually
              </button>
            </div>
          </div>
        )}
        {currentLocation && !isLoadingLocation && (
          <div className="space-y-1">
            <div className="text-sm text-green-400">✓ Location detected</div>
            <div className="text-xs text-gray-400">
              {currentLocation.lat.toFixed(4)}, {currentLocation.lng.toFixed(4)}
            </div>
            <div className="flex space-x-2">
              <button 
                onClick={requestLocation}
                className="text-xs bg-neutral-700 hover:bg-neutral-600 text-white px-2 py-1 rounded transition-colors"
              >
                Refresh
              </button>
              <button 
                onClick={() => {
                  console.log('=== MANUAL GEOLOCATION TEST ===');
                  console.log('Testing geolocation manually...');
                  requestLocation();
                }}
                className="text-xs bg-blue-600 hover:bg-blue-700 text-white px-2 py-1 rounded transition-colors"
              >
                Test Auto
              </button>
            </div>
          </div>
        )}
        {!currentLocation && !isLoadingLocation && !locationError && (
          <div className="space-y-2">
            <div className="text-sm text-gray-400">Location not detected</div>
            <div className="flex space-x-2">
              <button 
                onClick={() => {
                  console.log('=== MANUAL GEOLOCATION TEST ===');
                  console.log('Testing geolocation manually...');
                  requestLocation();
                }}
                className="text-xs bg-[#f2561f] hover:bg-[#d94a1a] text-white px-2 py-1 rounded transition-colors"
              >
                Get My Location
              </button>
              <button 
                onClick={() => setShowManualLocation(true)}
                className="text-xs bg-neutral-700 hover:bg-neutral-600 text-white px-2 py-1 rounded transition-colors"
              >
                Set Manually
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Manual Location Input */}
      {showManualLocation && (
        <div className="absolute top-4 left-1/2 transform -translate-x-1/2 z-[1000] bg-neutral-800/90 backdrop-blur-sm text-white p-4 rounded-lg border border-neutral-700 max-w-sm">
          <h4 className="text-sm font-semibold mb-3">Set Location Manually</h4>
          <div className="space-y-2">
            <div>
              <label className="text-xs text-gray-400 block mb-1">Latitude</label>
              <input
                type="number"
                step="any"
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
                placeholder="e.g., 40.7128"
                className="w-full px-2 py-1 bg-neutral-700 border border-neutral-600 rounded text-sm text-white focus:outline-none focus:border-[#f2561f]"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 block mb-1">Longitude</label>
              <input
                type="number"
                step="any"
                value={manualLng}
                onChange={(e) => setManualLng(e.target.value)}
                placeholder="e.g., -74.0060"
                className="w-full px-2 py-1 bg-neutral-700 border border-neutral-600 rounded text-sm text-white focus:outline-none focus:border-[#f2561f]"
              />
            </div>
            <div className="flex space-x-2 pt-2">
              <button 
                onClick={setManualLocation}
                className="text-xs bg-[#f2561f] hover:bg-[#d94a1a] text-white px-3 py-1 rounded transition-colors"
              >
                Set Location
              </button>
              <button 
                onClick={() => {
                  setManualLat('40.7128');
                  setManualLng('-74.0060');
                }}
                className="text-xs bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded transition-colors"
              >
                NYC
              </button>
              <button 
                onClick={() => {
                  setShowManualLocation(false);
                  setManualLat('');
                  setManualLng('');
                }}
                className="text-xs bg-neutral-700 hover:bg-neutral-600 text-white px-3 py-1 rounded transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <MapContainer
        center={currentLocation ? [currentLocation.lat, currentLocation.lng] : [0, 0]}
        zoom={currentLocation ? 12 : 2}
        className="w-full h-full rounded-lg"
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom={true}
        zoomControl={true}
        dragging={true}
        doubleClickZoom={true}
        touchZoom={true}
        boxZoom={true}
        keyboard={true}
      >
        <MapClickHandler onLocationSelect={handleLocationSelect} />
        
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Current Location Marker */}
        {currentLocation && (
          <Marker 
            position={[currentLocation.lat, currentLocation.lng]}
            icon={currentLocationIcon}
          >
            <Popup>
              <div className="text-center">
                <h3 className="font-semibold text-gray-800">Your Current Location</h3>
                <p className="text-sm text-gray-600">
                  {currentLocation.lat.toFixed(4)}, {currentLocation.lng.toFixed(4)}
                </p>
                <p className="text-xs text-gray-500 mt-1">Click anywhere on the map to select a destination</p>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Selected Location Marker */}
        {selectedLocation && (
          <Marker 
            position={selectedLocation}
            icon={selectedLocationIcon}
          >
            <Popup>
              <div className="text-center">
                <h3 className="font-semibold text-gray-800">Selected Destination</h3>
                <p className="text-sm text-gray-600">
                  {selectedLocation[0].toFixed(4)}, {selectedLocation[1].toFixed(4)}
                </p>
                {distance !== null && (
                  <p className="text-sm text-[#f2561f] font-medium">
                    {distance.toFixed(2)} km away
                  </p>
                )}
              </div>
            </Popup>
          </Marker>
        )}

        {/* Path Line between current and selected location */}
        {currentLocation && selectedLocation && (
          <Polyline
            positions={getPathCoordinates()}
            pathOptions={{
              color: '#f2561f',
              weight: 4,
              opacity: 0.8,
              dashArray: '10, 10'
            }}
          />
        )}
      </MapContainer>
    </div>
  );
};
