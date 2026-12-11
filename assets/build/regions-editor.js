/*
 * maps – regions editor (backend page maps/regions). Data, endpoints and texts come from the data attributes of
 * #vm-region-group-builder; MapLibre from the maps module (window.VectorMaps.maplibregl). No inline styles (CSP):
 * the layout lives in regions-editor.css.
 */
(function vmRegionsBuilder() {
    var maplibregl = null;
    var I18N = {};

    /** Text of the editor (lang files: maps_regions_js_<key>), placeholders {0}, {1} … */
    function T(key) {
        var text = Object.prototype.hasOwnProperty.call(I18N, key) ? String(I18N[key]) : key;
        for (var i = 1; i < arguments.length; i += 1) {
            text = text.split('{' + (i - 1) + '}').join(String(arguments[i]));
        }
        return text;
    }

    function $(selector, root) {
        return (root || document).querySelector(selector);
    }

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function safeJsonParse(raw, fallback) {
        try {
            var parsed = JSON.parse(String(raw || ''));
            if (parsed && typeof parsed === 'object') {
                return parsed;
            }
        } catch (_err) {
            // ignore
        }

        return fallback;
    }

    function uid(prefix) {
        return prefix + '-' + Math.random().toString(36).slice(2, 10);
    }

    function hasOwn(obj, key) {
        return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
    }

    function normalizeOsmType(osmType) {
        var val = String(osmType || '').toLowerCase();
        if (val === 'relation' || val === 'r') return 'R';
        if (val === 'way' || val === 'w') return 'W';
        if (val === 'node' || val === 'n') return 'N';
        return '';
    }

    function toRad(value) {
        return value * Math.PI / 180;
    }

    // spherical polygon area in m² (after the geojson-area approach)
    function ringArea(ring) {
        var area = 0;
        if (!Array.isArray(ring) || ring.length < 3) {
            return 0;
        }

        for (var i = 0; i < ring.length; i += 1) {
            var lowerIndex = i;
            var middleIndex = (i + 1) % ring.length;
            var upperIndex = (i + 2) % ring.length;

            var p1 = ring[lowerIndex];
            var p2 = ring[middleIndex];
            var p3 = ring[upperIndex];

            if (!Array.isArray(p1) || !Array.isArray(p2) || !Array.isArray(p3)) {
                continue;
            }

            area += (toRad(p3[0]) - toRad(p1[0])) * Math.sin(toRad(p2[1]));
        }

        return area * 6378137 * 6378137 / 2;
    }

    function polygonArea(coords) {
        if (!Array.isArray(coords) || !coords.length) {
            return 0;
        }

        var area = Math.abs(ringArea(coords[0]));
        for (var i = 1; i < coords.length; i += 1) {
            area -= Math.abs(ringArea(coords[i]));
        }

        return Math.max(0, area);
    }

    function geometryAreaSqm(geometry) {
        if (!geometry || typeof geometry !== 'object') {
            return 0;
        }

        if (geometry.type === 'Polygon') {
            return polygonArea(geometry.coordinates);
        }

        if (geometry.type === 'MultiPolygon') {
            return (geometry.coordinates || []).reduce(function (sum, polygonCoords) {
                return sum + polygonArea(polygonCoords);
            }, 0);
        }

        return 0;
    }

    function ensureHexColor(value, fallback) {
        var color = String(value || '').trim();
        if (/^#(?:[0-9a-fA-F]{3}){1,2}$/.test(color)) {
            return color;
        }

        return fallback || '#2f855a';
    }

    // hex (with alpha), rgb(a) and hsl(a) – free input including transparency
    function ensureCssColor(value, fallback) {
        var color = String(value || '').trim();
        if (/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(color)) {
            return color;
        }
        if (/^(rgb|rgba|hsl|hsla)\(\s*[\d.,%\s\/-]+\)$/i.test(color)) {
            return color;
        }

        return fallback;
    }

    function clampOpacity(value, fallback) {
        var num = Number(value);
        if (!Number.isFinite(num)) {
            return fallback;
        }

        return Math.min(1, Math.max(0, num));
    }

    function defaultColors() {
        return {
            active: '#2f855a',
            inactive: '#9ca3af',
            active_opacity: 0.42,
            inactive_opacity: 0.15,
            levels: {
                country: '#0f766e',
                state: '#2563eb',
                county: '#f59e0b',
                city: '#2f855a',
            },
            levels_opacity: {
                country: 0.42,
                state: 0.42,
                county: 0.42,
                city: 0.42,
            },
        };
    }

    function normalizeBoundaryLevel(value) {
        var level = String(value || '').toLowerCase().trim();
        if (level === 'country' || level === 'state' || level === 'county' || level === 'city') {
            return level;
        }

        return 'city';
    }

    function detectBoundaryLevelFromSearchItem(item) {
        var addresstype = String(item && item.addresstype || '').toLowerCase();
        var type = String(item && item.type || '').toLowerCase();
        var placeRank = Number(item && item.place_rank || 0);

        if (addresstype === 'country' || type === 'country' || (placeRank > 0 && placeRank <= 6)) {
            return 'country';
        }
        if (addresstype === 'state' || addresstype === 'province' || addresstype === 'region' || placeRank <= 10) {
            return 'state';
        }
        if (addresstype === 'county' || addresstype === 'district' || addresstype === 'municipality' || placeRank <= 14) {
            return 'county';
        }

        return 'city';
    }

    function defaultOptimize() {
        return {
            enabled: false,
            precision: 6,
        };
    }

    function normalizeOptimize(raw) {
        var defaults = defaultOptimize();
        if (!raw || typeof raw !== 'object') {
            return defaults;
        }

        var precision = Number(raw.precision);
        if (!Number.isFinite(precision)) {
            precision = defaults.precision;
        }
        precision = Math.round(precision);
        precision = Math.max(4, Math.min(7, precision));

        return {
            enabled: !!raw.enabled,
            precision: precision,
        };
    }

    function normalizeColors(raw) {
        var defaults = defaultColors();
        if (!raw || typeof raw !== 'object') {
            return defaults;
        }

        var rawLevels = raw.levels && typeof raw.levels === 'object' ? raw.levels : {};
        var rawLevelsOpacity = raw.levels_opacity && typeof raw.levels_opacity === 'object' ? raw.levels_opacity : {};

        return {
            active: ensureCssColor(raw.active, defaults.active),
            inactive: ensureCssColor(raw.inactive, defaults.inactive),
            active_opacity: clampOpacity(raw.active_opacity, defaults.active_opacity),
            inactive_opacity: clampOpacity(raw.inactive_opacity, defaults.inactive_opacity),
            levels: {
                country: ensureCssColor(rawLevels.country, defaults.levels.country),
                state: ensureCssColor(rawLevels.state, defaults.levels.state),
                county: ensureCssColor(rawLevels.county, defaults.levels.county),
                city: ensureCssColor(rawLevels.city, defaults.levels.city),
            },
            levels_opacity: {
                country: clampOpacity(rawLevelsOpacity.country, defaults.levels_opacity.country),
                state: clampOpacity(rawLevelsOpacity.state, defaults.levels_opacity.state),
                county: clampOpacity(rawLevelsOpacity.county, defaults.levels_opacity.county),
                city: clampOpacity(rawLevelsOpacity.city, defaults.levels_opacity.city),
            },
        };
    }

    function buildProxyUrl(proxyBase, targetUrl) {
        var url = new URL(proxyBase, window.location.href);
        url.searchParams.set('target_url', targetUrl);
        return url.toString();
    }

    function buildNominatimUrl(path, params) {
        var url = new URL('https://nominatim.openstreetmap.org' + path);
        Object.keys(params || {}).forEach(function (key) {
            var value = params[key];
            if (value !== undefined && value !== null && String(value) !== '') {
                url.searchParams.set(key, String(value));
            }
        });
        return url.toString();
    }

    function buildCountryLandFallbackUrl(countryCode3) {
        var code = String(countryCode3 || '').trim().toUpperCase();
        if (!/^[A-Z]{3}$/.test(code)) {
            return '';
        }

        return 'https://raw.githubusercontent.com/johan/world.geo.json/master/countries/' + code + '.geo.json';
    }

    function buildGeoBoundariesMetaUrl(countryCode3) {
        var code = String(countryCode3 || '').trim().toUpperCase();
        if (!/^[A-Z]{3}$/.test(code)) {
            return '';
        }

        return 'https://www.geoboundaries.org/api/current/gbOpen/' + code + '/ADM0/';
    }

    function extractPolygonGeometryFromGeoJson(raw) {
        if (!raw || typeof raw !== 'object') {
            return null;
        }

        if ((raw.type === 'Polygon' || raw.type === 'MultiPolygon') && Array.isArray(raw.coordinates)) {
            return raw;
        }

        if (raw.type === 'Feature' && raw.geometry && (raw.geometry.type === 'Polygon' || raw.geometry.type === 'MultiPolygon')) {
            return raw.geometry;
        }

        if (raw.type === 'FeatureCollection' && Array.isArray(raw.features)) {
            for (var i = 0; i < raw.features.length; i += 1) {
                var feature = raw.features[i];
                if (feature && feature.geometry && (feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon')) {
                    return feature.geometry;
                }
            }
        }

        return null;
    }

    function fetchNominatimLookupGeometry(proxyBase, searchItem) {
        var lookupUrl = buildNominatimUrl('/lookup', {
            format: 'jsonv2',
            polygon_geojson: 1,
            polygon_threshold: resolvePolygonThreshold(searchItem),
            osm_ids: String(searchItem.osm_type) + String(searchItem.osm_id),
        });

        return fetch(buildProxyUrl(proxyBase, lookupUrl), { credentials: 'same-origin' })
            .then(function (response) {
                return response.json();
            })
            .then(function (data) {
                var entry = Array.isArray(data) && data[0] ? data[0] : null;
                if (!entry || !entry.geojson) {
                    throw new Error(T('no_polygon'));
                }

                return {
                    geometry: entry.geojson,
                    entry: entry,
                    source: 'nominatim',
                };
            });
    }

    function fetchCountryLandGeometry(proxyBase, searchItem) {
        var countryCode3 = searchItem && searchItem.country_code3;
        var metaUrl = buildGeoBoundariesMetaUrl(countryCode3);
        var fallbackUrl = buildCountryLandFallbackUrl(countryCode3);
        if (!metaUrl) {
            throw new Error('No valid ISO3 country code for the land area import');
        }

        function fetchGeoJsonGeometry(sourceUrl) {
            if (!sourceUrl) {
                return Promise.reject(new Error('No land area URL available'));
            }

            return fetch(buildProxyUrl(proxyBase, sourceUrl), { credentials: 'same-origin' })
                .then(function (response) {
                    if (!response.ok) {
                        throw new Error('Land area data could not be loaded');
                    }
                    return response.json();
                })
                .then(function (raw) {
                    var geometry = extractPolygonGeometryFromGeoJson(raw);
                    if (!geometry) {
                        throw new Error('Land area data contains no polygon geometry');
                    }

                    return {
                        geometry: geometry,
                        entry: null,
                        source: 'land',
                    };
                });
        }

        return fetch(buildProxyUrl(proxyBase, metaUrl), { credentials: 'same-origin' })
            .then(function (response) {
                if (!response.ok) {
                    throw new Error('geoBoundaries metadata could not be loaded');
                }
                return response.json();
            })
            .then(function (meta) {
                var sourceUrl = String(meta && (meta.simplifiedGeometryGeoJSON || meta.gjDownloadURL) || '');
                return fetchGeoJsonGeometry(sourceUrl);
            })
            .catch(function () {
                // fallback when geoBoundaries is not reachable
                return fetchGeoJsonGeometry(fallbackUrl);
            });
    }

    function isCountryLikeResult(item) {
        var addresstype = String(item && item.addresstype || '').toLowerCase();
        var type = String(item && item.type || '').toLowerCase();
        var placeRank = Number(item && item.place_rank || 0);
        return addresstype === 'country' || type === 'country' || (placeRank > 0 && placeRank <= 6);
    }

    function countGeometryPoints(geometry) {
        var count = 0;

        function scan(coords) {
            if (!Array.isArray(coords)) {
                return;
            }

            if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
                count += 1;
                return;
            }

            coords.forEach(scan);
        }

        if (!geometry || typeof geometry !== 'object') {
            return 0;
        }

        scan(geometry.coordinates);
        return count;
    }

    function resolvePolygonThreshold(searchItem) {
        var addresstype = String(searchItem && searchItem.addresstype || '').toLowerCase();
        var placeRank = Number(searchItem && searchItem.place_rank || 0);

        // coarser simplification for large areas, finer for cities
        if (addresstype === 'country' || placeRank <= 6) {
            return '0.05';
        }
        if (addresstype === 'state' || addresstype === 'province' || addresstype === 'region' || placeRank <= 10) {
            return '0.012';
        }
        if (addresstype === 'county' || addresstype === 'district' || placeRank <= 14) {
            return '0.004';
        }

        return '0.0015';
    }

    function simplifyRingToBudget(ring, step) {
        if (!Array.isArray(ring) || ring.length < 8 || step <= 1) {
            return ring;
        }

        var out = [];
        var lastIndex = ring.length - 1;
        var i;

        out.push(ring[0]);
        for (i = 1; i < lastIndex; i += step) {
            out.push(ring[i]);
        }
        out.push(ring[lastIndex]);

        if (out.length < 4) {
            return ring;
        }

        return out;
    }

    function simplifyGeometryToPointBudget(geometry, maxPoints) {
        var pointCount = countGeometryPoints(geometry);
        if (pointCount <= maxPoints) {
            return geometry;
        }

        var step = Math.ceil(pointCount / maxPoints);
        var type = geometry && geometry.type;
        if (type !== 'Polygon' && type !== 'MultiPolygon') {
            return geometry;
        }

        var clone = JSON.parse(JSON.stringify(geometry));
        if (type === 'Polygon') {
            clone.coordinates = (clone.coordinates || []).map(function (ring) {
                return simplifyRingToBudget(ring, step);
            });
        } else {
            clone.coordinates = (clone.coordinates || []).map(function (polygon) {
                return (polygon || []).map(function (ring) {
                    return simplifyRingToBudget(ring, step);
                });
            });
        }

        return clone;
    }

    function flattenGeometryPolygons(geometry) {
        if (!geometry || typeof geometry !== 'object') {
            return [];
        }

        if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
            return [geometry.coordinates];
        }

        if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
            return geometry.coordinates.filter(function (polygon) {
                return Array.isArray(polygon);
            });
        }

        return [];
    }

    function geometryCenter(geometry) {
        var minLng = Infinity;
        var minLat = Infinity;
        var maxLng = -Infinity;
        var maxLat = -Infinity;

        function scan(coords) {
            if (!Array.isArray(coords)) {
                return;
            }

            if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
                var lng = Number(coords[0]);
                var lat = Number(coords[1]);
                if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
                    return;
                }

                if (lng < minLng) minLng = lng;
                if (lat < minLat) minLat = lat;
                if (lng > maxLng) maxLng = lng;
                if (lat > maxLat) maxLat = lat;
                return;
            }

            coords.forEach(scan);
        }

        if (!geometry || typeof geometry !== 'object') {
            return null;
        }

        scan(geometry.coordinates);

        if (!Number.isFinite(minLng) || !Number.isFinite(minLat) || !Number.isFinite(maxLng) || !Number.isFinite(maxLat)) {
            return null;
        }

        return [(minLng + maxLng) / 2, (minLat + maxLat) / 2];
    }

    function regionLabelCenterFromPolygons(regionPolygons) {
        if (!Array.isArray(regionPolygons) || !regionPolygons.length) {
            return null;
        }

        return geometryCenter({ type: 'MultiPolygon', coordinates: regionPolygons });
    }

    function createEmptyRegion() {
        return {
            id: uid('region'),
            key: '',
            name: '',
            label: '',
            color: '',
            url: '',
            info: '',
            countrycodes: 'de',
            search: '',
            searchResults: [],
            cities: [],
            showAllCities: false,
            busy: false,
        };
    }

    function normalizeState(raw) {
        var state = {
            description: String(raw && raw.description ? raw.description : ''),
            colors: normalizeColors(raw && raw.colors),
            optimize: normalizeOptimize(raw && raw.optimize),
            regions: [],
        };

        var regionsRaw = raw && Array.isArray(raw.regions) ? raw.regions : [];
        regionsRaw.forEach(function (regionRaw) {
            var region = createEmptyRegion();
            region.id = String(regionRaw.id || uid('region'));
            region.key = String(regionRaw.key || '');
            region.name = String(regionRaw.name || '');
            region.label = hasOwn(regionRaw, 'label') ? String(regionRaw.label || '') : String(regionRaw.name || '');
            region.color = ensureCssColor(regionRaw.color, '');
            region.url = String(regionRaw.url || '');
            region.info = String(regionRaw.info || '');
            region.countrycodes = String(regionRaw.countrycodes || '');
            region.showAllCities = !!regionRaw.showAllCities;
            region.cities = Array.isArray(regionRaw.cities) ? regionRaw.cities.map(function (cityRaw) {
                var geometry = cityRaw && cityRaw.geometry && typeof cityRaw.geometry === 'object'
                    ? cityRaw.geometry
                    : null;
                return {
                    id: String(cityRaw.id || uid('city')),
                    name: String(cityRaw.name || ''),
                    label: hasOwn(cityRaw, 'label') ? String(cityRaw.label || '') : String(cityRaw.name || ''),
                    display_name: String(cityRaw.display_name || cityRaw.name || ''),
                    boundary_level: normalizeBoundaryLevel(cityRaw.boundary_level),
                    osm_type: normalizeOsmType(cityRaw.osm_type || ''),
                    osm_id: Number(cityRaw.osm_id || 0),
                    geometry: geometry,
                    url: String(cityRaw.url || ''),
                    info: String(cityRaw.info || ''),
                    area_km2: Number(cityRaw.area_km2 || 0),
                    active: cityRaw.active !== false,
                };
            }).filter(function (city) {
                return city.geometry && city.name;
            }) : [];

            state.regions.push(region);
        });

        return state;
    }

    function stateToPayload(state) {
        return {
            description: String(state.description || ''),
            colors: normalizeColors(state.colors),
            optimize: normalizeOptimize(state.optimize),
            regions: state.regions.map(function (region) {
                return {
                    key: String(region.key || ''),
                    name: String(region.name || ''),
                    label: String(region.label || ''),
                    color: ensureCssColor(region.color, ''),
                    url: String(region.url || ''),
                    info: String(region.info || ''),
                    countrycodes: String(region.countrycodes || ''),
                    cities: region.cities.map(function (city) {
                        return {
                            name: city.name,
                            label: String(city.label || ''),
                            display_name: city.display_name,
                            boundary_level: normalizeBoundaryLevel(city.boundary_level),
                            osm_type: city.osm_type,
                            osm_id: city.osm_id,
                            geometry: city.geometry,
                            url: city.url,
                            info: city.info,
                            area_km2: city.area_km2,
                            active: city.active !== false,
                        };
                    }),
                };
            }),
        };
    }

    function gatherStats(state) {
        var regionCount = state.regions.length;
        var cityCount = 0;
        var areaTotal = 0;

        state.regions.forEach(function (region) {
            region.cities.forEach(function (city) {
                cityCount += 1;
                areaTotal += Number(city.area_km2 || 0);
            });
        });

        return {
            regionCount: regionCount,
            cityCount: cityCount,
            areaTotal: Number(areaTotal.toFixed(3)),
        };
    }

    function createBuilder(root) {
        var MAX_PRETTY_GEOJSON_FEATURES = 120;
        var MAX_BOUNDS_POINTS = 3000;
        var MAX_PREVIEW_CITY_FEATURES = 120;
        var MAX_VISIBLE_CITY_ROWS = 180;
        var regionList = $('#vm-region-list', root);
        var addRegionButton = $('#vm-add-region', root);
        var payloadInput = $('#vm-group-payload');
        var groupDescription = $('#vm-group-description');
        var groupKeyInput = $('#vm-group-key');
        var groupNameInput = $('#vm-group-name');
        var generatedGeoJson = $('#vm-generated-geojson');
        var statRegions = $('#vm-stat-regions');
        var statCities = $('#vm-stat-cities');
        var statArea = $('#vm-stat-area');
        var form = $('#vm-region-group-form');

        var colorControls = {
            active: { text: $('#vm-color-active'), picker: $('#vm-color-active-picker') },
            inactive: { text: $('#vm-color-inactive'), picker: $('#vm-color-inactive-picker') },
            country: { text: $('#vm-color-country'), picker: $('#vm-color-country-picker') },
            state: { text: $('#vm-color-state'), picker: $('#vm-color-state-picker') },
            county: { text: $('#vm-color-county'), picker: $('#vm-color-county-picker') },
            city: { text: $('#vm-color-city'), picker: $('#vm-color-city-picker') },
            countryOpacity: $('#vm-opacity-country'),
            stateOpacity: $('#vm-opacity-state'),
            countyOpacity: $('#vm-opacity-county'),
            cityOpacity: $('#vm-opacity-city'),
            activeOpacity: $('#vm-opacity-active'),
            inactiveOpacity: $('#vm-opacity-inactive'),
        };
        var optimizeControls = {
            enabled: $('#vm-optimize-enabled'),
            precision: $('#vm-optimize-precision'),
        };

        var proxyBase = root.getAttribute('data-proxy-url') || '';
        var initialGroupKey = String(root.getAttribute('data-initial-group-key') || '').trim();
        var initialPayloadRaw = root.getAttribute('data-initial-payload') || '{}';
        var initialState = normalizeState(safeJsonParse(initialPayloadRaw, { description: '', regions: [] }));

        var state = initialState;
        var map = null;
        var popup = null;
        var sourceId = 'vm-group-preview-source';
        var syncOptions = { fit: false, persistPayload: false };
        var fitBoundsToken = 0;
        var mapEnabled = false;
        var mapReady = false;
        var labelMarkers = [];
        var mapContainer = $('#vm-builder-map');
        var latestPreviewGeojson = { type: 'FeatureCollection', features: [] };
        var latestPreviewTruncated = 0;
        var dataLoadedFromApi = false;
        var statusNode = $('#vm-rg-status', root);
        var geojsonDetails = $('#vm-rg-geojson-details');
        var syncTimer = 0;
        var mapDark = false;

        // screen reader status (live region); emptied first so the same message is announced again
        function announce(message) {
            if (!statusNode) {
                return;
            }
            statusNode.textContent = '';
            window.setTimeout(function () {
                statusNode.textContent = String(message || '');
            }, 60);
        }

        // focus an element of the region list after it was rendered again
        function focusSoon(selector) {
            window.requestAnimationFrame(function () {
                var el = selector ? document.querySelector(selector) : null;
                if (el && typeof el.focus === 'function') {
                    el.focus();
                }
            });
        }

        function regionTitle(region) {
            var index = state.regions.indexOf(region);
            var name = String(region.name || '').trim();
            return name || T('region', index + 1);
        }

        if (groupDescription) {
            groupDescription.value = state.description || '';
        }

        function syncColorControlsFromState() {
            var colors = state.colors;

            if (colorControls.active.text) {
                colorControls.active.text.value = colors.active;
            }
            if (colorControls.active.picker && /^#[0-9a-fA-F]{6}$/.test(colors.active)) {
                colorControls.active.picker.value = colors.active;
            }
            if (colorControls.inactive.text) {
                colorControls.inactive.text.value = colors.inactive;
            }
            if (colorControls.inactive.picker && /^#[0-9a-fA-F]{6}$/.test(colors.inactive)) {
                colorControls.inactive.picker.value = colors.inactive;
            }
            ['country', 'state', 'county', 'city'].forEach(function (level) {
                var pair = colorControls[level];
                var levelColor = colors.levels && colors.levels[level] ? colors.levels[level] : '';
                if (!pair) {
                    return;
                }

                if (pair.text) {
                    pair.text.value = levelColor;
                }
                if (pair.picker && /^#[0-9a-fA-F]{6}$/.test(levelColor)) {
                    pair.picker.value = levelColor;
                }

                var opacityField = colorControls[level + 'Opacity'];
                var levelOpacity = colors.levels_opacity && Number.isFinite(Number(colors.levels_opacity[level]))
                    ? Number(colors.levels_opacity[level])
                    : 0.42;
                if (opacityField) {
                    opacityField.value = String(Math.round(levelOpacity * 100));
                }
            });
            if (colorControls.activeOpacity) {
                colorControls.activeOpacity.value = String(Math.round(colors.active_opacity * 100));
            }
            if (colorControls.inactiveOpacity) {
                colorControls.inactiveOpacity.value = String(Math.round(colors.inactive_opacity * 100));
            }
        }

        function bindColorControls() {
            ['active', 'inactive'].forEach(function (kind) {
                var pair = colorControls[kind];

                if (pair.text) {
                    pair.text.addEventListener('input', function () {
                        var valid = ensureCssColor(pair.text.value, '');
                        if (valid) {
                            state.colors[kind] = valid;
                            if (pair.picker && /^#[0-9a-fA-F]{6}$/.test(valid)) {
                                pair.picker.value = valid;
                            }
                            queueSync({ typing: true });
                        }
                    });
                }

                if (pair.picker) {
                    pair.picker.addEventListener('input', function () {
                        state.colors[kind] = pair.picker.value;
                        if (pair.text) {
                            pair.text.value = pair.picker.value;
                        }
                        queueSync({ typing: true });
                    });
                }
            });

            ['country', 'state', 'county', 'city'].forEach(function (level) {
                var pair = colorControls[level];
                if (!pair) {
                    return;
                }

                if (pair.text) {
                    pair.text.addEventListener('input', function () {
                        var valid = ensureCssColor(pair.text.value, '');
                        if (valid) {
                            state.colors.levels[level] = valid;
                            if (pair.picker && /^#[0-9a-fA-F]{6}$/.test(valid)) {
                                pair.picker.value = valid;
                            }
                            queueSync({ typing: true });
                        }
                    });
                }

                if (pair.picker) {
                    pair.picker.addEventListener('input', function () {
                        state.colors.levels[level] = pair.picker.value;
                        if (pair.text) {
                            pair.text.value = pair.picker.value;
                        }
                        queueSync({ typing: true });
                    });
                }

                var opacityField = colorControls[level + 'Opacity'];
                if (opacityField) {
                    opacityField.addEventListener('input', function () {
                        state.colors.levels_opacity[level] = clampOpacity(Number(opacityField.value) / 100, state.colors.levels_opacity[level]);
                        queueSync({ typing: true });
                    });
                }
            });

            if (colorControls.activeOpacity) {
                colorControls.activeOpacity.addEventListener('input', function () {
                    state.colors.active_opacity = clampOpacity(Number(colorControls.activeOpacity.value) / 100, state.colors.active_opacity);
                    queueSync({ typing: true });
                });
            }

            if (colorControls.inactiveOpacity) {
                colorControls.inactiveOpacity.addEventListener('input', function () {
                    state.colors.inactive_opacity = clampOpacity(Number(colorControls.inactiveOpacity.value) / 100, state.colors.inactive_opacity);
                    queueSync({ typing: true });
                });
            }
        }

        function syncOptimizeControlsFromState() {
            var optimize = normalizeOptimize(state.optimize);
            state.optimize = optimize;

            if (optimizeControls.enabled) {
                optimizeControls.enabled.checked = optimize.enabled;
            }
            if (optimizeControls.precision) {
                optimizeControls.precision.value = String(optimize.precision);
                optimizeControls.precision.disabled = !optimize.enabled;
            }
        }

        function bindOptimizeControls() {
            if (optimizeControls.enabled) {
                optimizeControls.enabled.addEventListener('change', function () {
                    state.optimize.enabled = !!optimizeControls.enabled.checked;
                    if (optimizeControls.precision) {
                        optimizeControls.precision.disabled = !state.optimize.enabled;
                    }
                    queueSync({ persistPayload: true });
                });
            }

            if (optimizeControls.precision) {
                optimizeControls.precision.addEventListener('input', function () {
                    var precision = Number(optimizeControls.precision.value);
                    if (!Number.isFinite(precision)) {
                        return;
                    }
                    precision = Math.max(4, Math.min(7, Math.round(precision)));
                    state.optimize.precision = precision;
                    optimizeControls.precision.value = String(precision);
                    queueSync({ persistPayload: true });
                });
            }
        }

        function renderMapPlaceholder(statusText) {
            if (!mapContainer || mapEnabled) {
                return;
            }

            mapContainer.innerHTML = ''
                + '<div class="vm-rg-placeholder">'
                + '  <div>'
                + '    <p>' + escapeHtml(statusText || T('preview_paused')) + '</p>'
                + '    <button type="button" class="rex-button" data-variant="primary" data-size="sm" data-action="enable-live-preview">' + escapeHtml(T('preview_enable')) + '</button>'
                + '  </div>'
                + '</div>';
        }

        function isDarkPage() {
            if (window.VectorMaps && typeof window.VectorMaps.isDarkPage === 'function') {
                return !!window.VectorMaps.isDarkPage();
            }
            return document.body.classList.contains('rex-theme-dark');
        }

        function mapStyleUrl() {
            mapDark = isDarkPage();
            return buildProxyUrl(proxyBase, 'https://tiles.openfreemap.org/styles/' + (mapDark ? 'dark' : 'liberty'));
        }

        // overlay of the preview: added again after every style change (light/dark)
        function addOverlay() {
            if (!map || map.getSource(sourceId)) {
                return;
            }

            map.addSource(sourceId, {
                type: 'geojson',
                data: latestPreviewGeojson,
            });

            map.addLayer({
                id: 'vm-region-fill',
                type: 'fill',
                source: sourceId,
                filter: ['==', ['get', 'level'], 'region'],
                paint: {
                    'fill-color': ['coalesce', ['get', 'fill'], '#2f855a'],
                    'fill-opacity': ['coalesce', ['get', 'fill_opacity'], 0.18],
                },
            });

            map.addLayer({
                id: 'vm-region-line',
                type: 'line',
                source: sourceId,
                filter: ['==', ['get', 'level'], 'region'],
                paint: {
                    'line-color': ['coalesce', ['get', 'fill'], '#1f5f43'],
                    'line-width': 2,
                },
            });

            map.addLayer({
                id: 'vm-city-fill',
                type: 'fill',
                source: sourceId,
                filter: ['==', ['get', 'level'], 'city'],
                paint: {
                    'fill-color': ['coalesce', ['get', 'fill'], '#2f855a'],
                    'fill-opacity': ['coalesce', ['get', 'fill_opacity'], 0.42],
                },
            });

            // boundaries between areas: light lines on the light map, dark lines on the dark map
            map.addLayer({
                id: 'vm-city-line',
                type: 'line',
                source: sourceId,
                filter: ['==', ['get', 'level'], 'city'],
                paint: {
                    'line-color': mapDark ? '#0c0a08' : '#ffffff',
                    'line-width': 1,
                },
            });
        }

        function onThemeChange() {
            if (!map || isDarkPage() === mapDark) {
                return;
            }
            map.setStyle(mapStyleUrl());
        }

        function initMap() {
            if (!mapEnabled) {
                return;
            }

            if (!maplibregl) {
                // MapLibre comes with the maps module – wait for it
                if (window.VectorMaps && window.VectorMaps.ready) {
                    window.VectorMaps.ready.then(function () {
                        maplibregl = window.VectorMaps.maplibregl || window.maplibregl || null;
                        if (maplibregl) {
                            initMap();
                        }
                    });
                }
                return;
            }

            if (map) {
                return;
            }

            if (mapContainer) {
                mapContainer.innerHTML = '';
            }

            map = new maplibregl.Map({
                container: mapContainer,
                style: mapStyleUrl(),
                center: [10.4, 51.2],
                zoom: 5.3,
                transformRequest: function (url) {
                    if (url.indexOf('tiles.openfreemap.org/') !== -1 || url.indexOf('nominatim.openstreetmap.org/') !== -1) {
                        return { url: buildProxyUrl(proxyBase, url) };
                    }
                    return { url: url };
                },
            });

            map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

            map.on('style.load', function () {
                addOverlay();
                if (mapReady) {
                    updatePreview(latestPreviewGeojson, false);
                }
            });

            document.body.addEventListener('rex:theme.change', onThemeChange);

            map.on('load', function () {
                addOverlay();

                var clickHandler = function (event) {
                    var features = map.queryRenderedFeatures(event.point, {
                        layers: ['vm-city-fill', 'vm-region-fill'],
                    });
                    if (!features.length) {
                        return;
                    }

                    var feature = features[0];
                    var props = feature.properties || {};
                    var label = props.name || T('area');
                    var regionLabel = props.region_name || '';
                    var info = props.info || '';
                    var url = props.url || '';

                    var html = '<strong>' + escapeHtml(label) + '</strong>';
                    if (regionLabel && regionLabel !== label) {
                        html += '<br><small class="rex-u-text-muted">' + escapeHtml(T('region_prefix', regionLabel)) + '</small>';
                    }
                    if (info) {
                        html += '<div class="vm-rg-popup-line">' + escapeHtml(info) + '</div>';
                    }
                    if (url) {
                        html += '<div class="vm-rg-popup-line"><a href="' + escapeHtml(url) + '" target="_blank" rel="noopener">' + escapeHtml(T('open_link')) + '</a></div>';
                    }

                    if (popup) {
                        popup.remove();
                    }

                    popup = new maplibregl.Popup({ closeButton: true, closeOnClick: true })
                        .setLngLat(event.lngLat)
                        .setHTML(html)
                        .addTo(map);
                };

                map.on('click', 'vm-city-fill', clickHandler);
                map.on('click', 'vm-region-fill', clickHandler);

                mapReady = true;
                updatePreview(latestPreviewGeojson, true);
            });
        }

        function enableLivePreview() {
            if (mapEnabled) {
                return;
            }

            mapEnabled = true;
            initMap();
        }

        function fitGeoJsonBounds(geojson) {
            if (!map || !mapReady) {
                return;
            }

            if (!geojson.features.length) {
                return;
            }

            var bounds = new maplibregl.LngLatBounds();
            var pointCount = 0;

            function extendCoords(coords) {
                if (!Array.isArray(coords)) {
                    return;
                }

                if (pointCount > MAX_BOUNDS_POINTS) {
                    return;
                }

                if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
                    bounds.extend([coords[0], coords[1]]);
                    pointCount += 1;
                    return;
                }

                coords.forEach(extendCoords);
            }

            geojson.features.forEach(function (feature) {
                if (feature && feature.geometry) {
                    extendCoords(feature.geometry.coordinates);
                }
            });

            if (!bounds.isEmpty()) {
                map.fitBounds(bounds, { padding: 42, duration: 350, maxZoom: 10.5 });
            }
        }

        function updatePreview(geojson, shouldFitBounds) {
            latestPreviewGeojson = geojson;

            if (!mapEnabled) {
                return;
            }

            if (!map || !mapReady) {
                return;
            }

            var source = map.getSource(sourceId);
            if (source) {
                source.setData(geojson);
                renderLabelMarkers(geojson);
                if (shouldFitBounds) {
                    var token = ++fitBoundsToken;
                    window.setTimeout(function () {
                        if (token !== fitBoundsToken) {
                            return;
                        }
                        fitGeoJsonBounds(geojson);
                    }, 0);
                }
            }
        }

        function clearLabelMarkers() {
            labelMarkers.forEach(function (marker) {
                try {
                    marker.remove();
                } catch (_err) {
                    // ignore
                }
            });
            labelMarkers = [];
        }

        function renderLabelMarkers(geojson) {
            clearLabelMarkers();

            if (!map || !mapReady || !geojson || !Array.isArray(geojson.features)) {
                return;
            }

            var labelFeatures = geojson.features.filter(function (feature) {
                if (!feature || !feature.geometry || feature.geometry.type !== 'Point') {
                    return false;
                }

                var props = feature.properties || {};
                if (props.vm_label !== true && props.vm_label !== 1 && props.vm_label !== '1') {
                    return false;
                }

                var text = String(props.label || '').trim();
                return text !== '';
            });

            // safety limit against a frozen UI with very many labels
            if (labelFeatures.length > 120) {
                labelFeatures = labelFeatures.slice(0, 120);
            }

            labelFeatures.forEach(function (feature) {
                var props = feature.properties || {};
                var coords = feature.geometry.coordinates;
                if (!Array.isArray(coords) || coords.length < 2) {
                    return;
                }

                var isRegion = String(props.label_kind || '') === 'region';
                var el = document.createElement('div');
                el.className = 'vm-dom-label' + (isRegion ? ' vm-dom-label--region' : '');
                el.textContent = String(props.label || '').trim();
                // colours of the data via CSSOM (allowed by the CSP, unlike style attributes)
                if (props.label_bg) {
                    el.style.background = ensureCssColor(props.label_bg, '');
                }
                if (props.label_color) {
                    el.style.color = ensureCssColor(props.label_color, '');
                }

                var marker = new maplibregl.Marker({ element: el, anchor: 'center' })
                    .setLngLat([Number(coords[0]), Number(coords[1])])
                    .addTo(map);

                labelMarkers.push(marker);
            });
        }

        function renderLoadingState(message) {
            if (!regionList) {
                return;
            }

            announce(message || T('loading'));
            regionList.innerHTML = '<div class="rex-alert" data-variant="info">'
                + '<i class="rex-icon fa-solid fa-spinner fa-spin" aria-hidden="true"></i> '
                + escapeHtml(message || T('loading'))
                + '</div>';
        }

        function loadGroupPayloadByApi(groupKey) {
            if (!groupKey || !root || !regionList) {
                return Promise.resolve(false);
            }

            var apiBase = root.getAttribute('data-regions-api-url') || '';
            if (!apiBase) {
                return Promise.resolve(false);
            }

            var url = new URL(apiBase, window.location.href);
            url.searchParams.set('action', 'get');
            url.searchParams.set('key', groupKey);

            renderLoadingState(T('loading_group'));

            return fetch(url.toString(), { credentials: 'same-origin' })
                .then(function (response) {
                    return response.json();
                })
                .then(function (data) {
                    var payload = data && typeof data === 'object' && data.payload && typeof data.payload === 'object'
                        ? data.payload
                        : null;

                    if (!payload) {
                        throw new Error('Invalid answer of the regions endpoint');
                    }

                    state = normalizeState(payload);
                    dataLoadedFromApi = true;

                    if (groupDescription) {
                        groupDescription.value = state.description || '';
                    }

                    syncColorControlsFromState();
                    syncOptimizeControlsFromState();
                    renderRegions();
                    sanitizeRegionKeys();
                    queueSync({ fit: true, persistPayload: true });

                    if (gatherStats(state).cityCount > 0) {
                        renderMapPlaceholder(T('preview_paused'));
                    }
                    announce(T('loaded', gatherStats(state).regionCount, gatherStats(state).cityCount));

                    return true;
                })
                .catch(function (error) {
                    window.console.error(error);
                    regionList.innerHTML = '<div class="rex-alert" data-variant="danger" role="alert">'
                        + escapeHtml(T('load_failed'))
                        + '</div>';
                    return false;
                });
        }

        function buildPreviewGeoJson(stateData, groupKey, groupName, maxCityFeatures) {
            var features = [];
            var cityFeatureCount = 0;
            var truncated = false;
            var colors = normalizeColors(stateData.colors);

            function resolveActiveFillForLevel(level) {
                var normalized = normalizeBoundaryLevel(level);
                if (colors.levels && colors.levels[normalized]) {
                    return colors.levels[normalized];
                }

                return colors.active;
            }

            function resolveActiveOpacityForLevel(level) {
                var normalized = normalizeBoundaryLevel(level);
                if (colors.levels_opacity && Number.isFinite(Number(colors.levels_opacity[normalized]))) {
                    return Number(colors.levels_opacity[normalized]);
                }

                return colors.active_opacity;
            }

            stateData.regions.forEach(function (region) {
                if (truncated) {
                    return;
                }

                var regionKey = String(region.key || '').trim() || region.id;
                var regionName = String(region.name || '').trim() || regionKey;
                var regionLabel = String(region.label || '').trim();
                var activeFill = ensureCssColor(region.color, '') || colors.active;
                var inactiveFill = colors.inactive;
                var regionUrl = String(region.url || '').trim();
                var regionInfo = String(region.info || '').trim();
                var regionPolygons = [];
                var regionArea = 0;
                var regionCityCount = 0;

                region.cities.forEach(function (city) {
                    if (truncated || !city.geometry) {
                        return;
                    }

                    if (cityFeatureCount >= maxCityFeatures) {
                        truncated = true;
                        return;
                    }

                    var cityActive = city.active !== false;
                    var cityArea = Number(city.area_km2 || 0);
                    var cityLabel = String(city.label || '').trim();
                    var cityLevel = normalizeBoundaryLevel(city.boundary_level);
                    var cityActiveFill = resolveActiveFillForLevel(cityLevel);
                    var cityActiveOpacity = resolveActiveOpacityForLevel(cityLevel);
                    regionArea += cityArea;
                    regionCityCount += 1;
                    cityFeatureCount += 1;

                    features.push({
                        type: 'Feature',
                        geometry: city.geometry,
                        properties: {
                            level: 'city',
                            group_key: groupKey,
                            group_name: groupName,
                            region_key: regionKey,
                            region_name: regionName,
                            name: city.name,
                            display_name: city.display_name,
                            boundary_level: cityLevel,
                            active: cityActive,
                            fill: cityActive ? cityActiveFill : inactiveFill,
                            fill_opacity: cityActive ? cityActiveOpacity : colors.inactive_opacity,
                            url: String(city.url || '').trim(),
                            region_url: regionUrl,
                            info: String(city.info || '').trim(),
                            osm_type: city.osm_type,
                            osm_id: city.osm_id,
                        },
                    });

                    flattenGeometryPolygons(city.geometry).forEach(function (polygon) {
                        regionPolygons.push(polygon);
                    });
                });

                if (regionPolygons.length) {
                    features.push({
                        type: 'Feature',
                        geometry: {
                            type: 'MultiPolygon',
                            coordinates: regionPolygons,
                        },
                        properties: {
                            level: 'region',
                            group_key: groupKey,
                            group_name: groupName,
                            region_key: regionKey,
                            region_name: regionName,
                            name: regionName,
                            fill: activeFill,
                            fill_opacity: Number((colors.active_opacity * 0.45).toFixed(3)),
                            url: regionUrl,
                            info: regionInfo,
                            city_count: regionCityCount,
                        },
                    });

                    if (regionLabel) {
                        var regionCenter = regionLabelCenterFromPolygons(regionPolygons);
                        if (regionCenter) {
                            features.push({
                                type: 'Feature',
                                geometry: {
                                    type: 'Point',
                                    coordinates: regionCenter,
                                },
                                properties: {
                                    level: 'label',
                                    vm_label: true,
                                    label_kind: 'region',
                                    label: regionLabel,
                                    label_bg: '#111827',
                                    label_color: '#ffffff',
                                    group_key: groupKey,
                                    group_name: groupName,
                                    region_key: regionKey,
                                    region_name: regionName,
                                },
                            });
                        }
                    }
                }
            });

            return {
                geojson: {
                    type: 'FeatureCollection',
                    features: features,
                },
                truncated: truncated,
                cityFeatureCount: cityFeatureCount,
            };
        }

        function writePayloadNow() {
            if (!payloadInput) {
                return;
            }

            payloadInput.value = JSON.stringify(stateToPayload(state));
        }

        function syncOutputs(options) {
            var opts = options || {};
            state.description = groupDescription ? String(groupDescription.value || '') : '';
            if (opts.persistPayload) {
                writePayloadNow();
            }

            var groupKey = groupKeyInput ? String(groupKeyInput.value || '') : '';
            var groupName = groupNameInput ? String(groupNameInput.value || '') : '';

            var stats = gatherStats(state);
            if (statRegions) statRegions.textContent = T('stat_regions', stats.regionCount);
            if (statCities) statCities.textContent = T('stat_cities', stats.cityCount);
            if (statArea) statArea.textContent = stats.areaTotal.toFixed(2) + ' km²';

            if (!mapEnabled) {
                latestPreviewTruncated = 0;
                updatePreview({ type: 'FeatureCollection', features: [] }, false);
                renderGeoJsonText();
                return;
            }

            var preview = buildPreviewGeoJson(state, groupKey, groupName, MAX_PREVIEW_CITY_FEATURES);
            latestPreviewTruncated = preview.truncated ? preview.cityFeatureCount : 0;
            updatePreview(preview.geojson, !!opts.fit);
            renderGeoJsonText();
        }

        // the GeoJSON text is only serialised while its disclosure is open (large geometries block the main thread)
        function renderGeoJsonText() {
            if (!generatedGeoJson || (geojsonDetails && !geojsonDetails.open)) {
                return;
            }

            if (!mapEnabled) {
                generatedGeoJson.value = T('preview_geojson_paused');
                return;
            }

            var geojson = latestPreviewGeojson;
            var pretty = geojson.features.length <= MAX_PRETTY_GEOJSON_FEATURES;
            generatedGeoJson.value = pretty ? JSON.stringify(geojson, null, 2) : JSON.stringify(geojson);
            if (latestPreviewTruncated) {
                generatedGeoJson.value += '\n\n' + T('preview_truncated', latestPreviewTruncated);
            }
        }

        // debounced: typing waits for a pause (opts.typing), structural changes follow quickly
        function queueSync(options) {
            var opts = options || {};
            if (opts.fit) {
                syncOptions.fit = true;
            }
            if (opts.persistPayload) {
                syncOptions.persistPayload = true;
            }

            window.clearTimeout(syncTimer);
            syncTimer = window.setTimeout(function () {
                var runOptions = {
                    fit: syncOptions.fit,
                    persistPayload: syncOptions.persistPayload,
                };
                syncOptions.fit = false;
                syncOptions.persistPayload = false;
                syncOutputs(runOptions);
            }, opts.typing ? 300 : 30);
        }

        function renderSearchResults(region, target) {
            if (!target) {
                return;
            }

            if (region.busy) {
                target.innerHTML = '<p class="vm-rg-result rex-u-text-muted"><i class="rex-icon fa-solid fa-spinner fa-spin" aria-hidden="true"></i> ' + escapeHtml(T('searching')) + '</p>';
                return;
            }

            if (!region.searchResults.length) {
                target.innerHTML = region.searchDone
                    ? '<p class="vm-rg-result rex-u-text-muted">' + escapeHtml(T('search_none')) + '</p>'
                    : '';
                return;
            }

            target.innerHTML = '<ul class="vm-rg-result-list" aria-label="' + escapeHtml(T('results_label', region.searchResults.length)) + '">'
                + region.searchResults.map(function (item, index) {
                    var subtitle = [item.addresstype || '', item.type || '', item.class || ''].filter(Boolean).join(' · ');
                    var isLargeArea = !!item.isLargeArea;
                    var textId = region.id + '-result-' + index;
                    return ''
                        + '<li class="vm-rg-result">'
                        + '    <div id="' + escapeHtml(textId) + '">'
                        + '      <strong>' + escapeHtml(item.name || item.display_name || T('place')) + '</strong><br>'
                        + '      <small class="rex-u-text-muted">' + escapeHtml(item.display_name || '') + '</small>'
                        + (subtitle ? '<br><small class="rex-u-text-muted">' + escapeHtml(subtitle) + '</small>' : '')
                        + (isLargeArea ? '<br><small class="rex-u-text-warning">' + escapeHtml(T('large_area')) + '</small>' : '')
                        + '    </div>'
                        + '    <button type="button" class="rex-button" data-variant="primary" data-size="xs" data-action="add-city" data-region-id="' + escapeHtml(region.id) + '" data-result-index="' + index + '" aria-describedby="' + escapeHtml(textId) + '">' + escapeHtml(T('add_boundary')) + '</button>'
                        + '</li>';
                }).join('')
                + '</ul>';
        }

        function showRegionError(region, message) {
            var target = regionList ? regionList.querySelector('[data-search-results="' + region.id + '"]') : null;
            if (target) {
                target.insertAdjacentHTML('afterbegin', '<div class="rex-alert" data-variant="danger">' + escapeHtml(message) + '</div>');
            }
        }

        function updateRegionSearchPanel(region) {
            if (!regionList) {
                return;
            }

            var target = regionList.querySelector('[data-search-results="' + region.id + '"]');
            renderSearchResults(region, target);
        }

        function renderRegions() {
            if (!regionList) {
                return;
            }

            if (!state.regions.length) {
                regionList.innerHTML = '<div class="rex-alert" data-variant="warning">' + escapeHtml(T('no_regions')) + '</div>';
                return;
            }

            regionList.innerHTML = state.regions.map(function (region, regionIndex) {
                var visibleCities = region.showAllCities ? region.cities : region.cities.slice(0, MAX_VISIBLE_CITY_ROWS);
                var cityRows = visibleCities.length
                    ? visibleCities.map(function (city, cityIndex) {
                        var cityLevel = normalizeBoundaryLevel(city.boundary_level);
                        var styleOptions = [
                            { value: 'country', label: T('level_country') },
                            { value: 'state', label: T('level_state') },
                            { value: 'county', label: T('level_county') },
                            { value: 'city', label: T('level_city') },
                        ].map(function (opt) {
                            return '<option value="' + opt.value + '"' + (cityLevel === opt.value ? ' selected' : '') + '>' + escapeHtml(opt.label) + '</option>';
                        }).join('');

                        var cityName = String(city.label || city.name || '');
                        var named = function (key) {
                            return escapeHtml(T('for_item', T(key), cityName));
                        };
                        return ''
                            + '<tr' + (city.active === false ? ' class="vm-rg-inactive"' : '') + '>'
                            + '<td><strong>' + escapeHtml(city.name) + '</strong><br><small class="rex-u-text-muted">' + escapeHtml(city.display_name || '') + '</small></td>'
                            + '<td><input type="text" class="rex-input" data-size="sm" data-field="city-label" data-region-id="' + escapeHtml(region.id) + '" data-city-index="' + cityIndex + '" value="' + escapeHtml(city.label || '') + '" placeholder="' + escapeHtml(T('city_label_placeholder')) + '" aria-label="' + named('col_label') + '"></td>'
                            + '<td><select class="rex-input" data-size="sm" data-field="city-level" data-region-id="' + escapeHtml(region.id) + '" data-city-index="' + cityIndex + '" aria-label="' + named('col_style') + '">' + styleOptions + '</select></td>'
                            + '<td class="rex-u-nowrap">' + Number(city.area_km2 || 0).toFixed(2) + ' km²</td>'
                            + '<td class="rex-u-align-center"><input type="checkbox" data-field="city-active" data-region-id="' + escapeHtml(region.id) + '" data-city-index="' + cityIndex + '"' + (city.active !== false ? ' checked' : '') + ' aria-label="' + named('city_active') + '"></td>'
                            + '<td><input type="text" class="rex-input" data-size="sm" data-field="city-url" data-region-id="' + escapeHtml(region.id) + '" data-city-index="' + cityIndex + '" value="' + escapeHtml(city.url || '') + '" placeholder="' + escapeHtml(T('city_url_placeholder')) + '" aria-label="' + named('col_link') + '"></td>'
                            + '<td><input type="text" class="rex-input" data-size="sm" data-field="city-info" data-region-id="' + escapeHtml(region.id) + '" data-city-index="' + cityIndex + '" value="' + escapeHtml(city.info || '') + '" placeholder="' + escapeHtml(T('city_info_placeholder')) + '" aria-label="' + named('col_info') + '"></td>'
                            + '<td class="vm-rg-shrink"><button type="button" class="rex-button" data-variant="danger" data-size="xs" data-action="remove-city" data-region-id="' + escapeHtml(region.id) + '" data-city-index="' + cityIndex + '" aria-label="' + named('remove') + '">' + escapeHtml(T('remove')) + '</button></td>'
                            + '</tr>';
                    }).join('')
                    : '<tr><td colspan="8" class="rex-u-text-muted">' + escapeHtml(T('no_cities')) + '</td></tr>';

                if (!region.showAllCities && region.cities.length > MAX_VISIBLE_CITY_ROWS) {
                    cityRows += ''
                        + '<tr>'
                        + '<td colspan="8" class="rex-u-text-muted">'
                        + escapeHtml(T('rows_limited', MAX_VISIBLE_CITY_ROWS, region.cities.length)) + ' '
                        + '<button type="button" class="rex-button" data-size="xs" data-action="show-all-cities" data-region-id="' + escapeHtml(region.id) + '" aria-label="' + escapeHtml(T('for_item', T('show_all'), title)) + '">' + escapeHtml(T('show_all')) + '</button>'
                        + '</td>'
                        + '</tr>';
                }

                var regionArea = region.cities.reduce(function (sum, city) {
                    return sum + Number(city.area_km2 || 0);
                }, 0);

                var title = regionTitle(region);
                var headingId = region.id + '-heading';
                return ''
                    + '<section class="rex-section vm-rg-region" data-region-id="' + escapeHtml(region.id) + '" aria-labelledby="' + escapeHtml(headingId) + '">'
                    + '  <header class="rex-section-header vm-rg-region-header">'
                    + '    <h3 class="vm-rg-region-title" id="' + escapeHtml(headingId) + '">' + escapeHtml(T('region', regionIndex + 1)) + '</h3>'
                    + '    <span class="rex-badge">' + escapeHtml(T('region_area', regionArea.toFixed(2))) + '</span>'
                    + '    <button type="button" class="rex-button" data-variant="danger" data-size="xs" data-action="remove-region" data-region-id="' + escapeHtml(region.id) + '" aria-label="' + escapeHtml(T('for_item', T('region_delete'), title)) + '">' + escapeHtml(T('region_delete')) + '</button>'
                    + '  </header>'
                    + '  <div class="rex-section-body">'
                    + '    <div class="vm-rg-fields">'
                    + '<div><label class="vm-rg-label" for="' + escapeHtml(region.id) + '-region-name">' + escapeHtml(T('name')) + '</label>'
                    + '<input type="text" class="rex-input" id="' + escapeHtml(region.id) + '-region-name" data-field="region-name" data-region-id="' + escapeHtml(region.id) + '" value="' + escapeHtml(region.name || '') + '" placeholder="' + escapeHtml(T('name_placeholder')) + '"></div>'
                    + '<div><label class="vm-rg-label" for="' + escapeHtml(region.id) + '-region-label">' + escapeHtml(T('label')) + '</label>'
                    + '<input type="text" class="rex-input" id="' + escapeHtml(region.id) + '-region-label" data-field="region-label" data-region-id="' + escapeHtml(region.id) + '" value="' + escapeHtml(region.label || '') + '" placeholder="' + escapeHtml(T('label_placeholder')) + '"></div>'
                    + '<div><label class="vm-rg-label" for="' + escapeHtml(region.id) + '-region-key">' + escapeHtml(T('key')) + '</label>'
                    + '<input type="text" class="rex-input" id="' + escapeHtml(region.id) + '-region-key" data-field="region-key" data-region-id="' + escapeHtml(region.id) + '" value="' + escapeHtml(region.key || '') + '" placeholder="' + escapeHtml(T('key_placeholder')) + '"></div>'
                    + '<div><label class="vm-rg-label" for="' + escapeHtml(region.id) + '-region-color">' + escapeHtml(T('color')) + '</label>'
                    + '  <div class="vm-rg-color-controls">'
                    + '    <input type="color" class="vm-rg-swatch" data-field="region-color-picker" data-region-id="' + escapeHtml(region.id) + '" value="' + escapeHtml(/^#[0-9a-fA-F]{6}$/.test(region.color || '') ? region.color : '#2f855a') + '" aria-label="' + escapeHtml(T('for_item', T('color_pick'), title)) + '">'
                    + '    <input type="text" class="rex-input" id="' + escapeHtml(region.id) + '-region-color" data-field="region-color" data-region-id="' + escapeHtml(region.id) + '" value="' + escapeHtml(region.color || '') + '" placeholder="' + escapeHtml(T('color_placeholder')) + '">'
                    + '  </div>'
                    + '</div>'
                    + '<div><label class="vm-rg-label" for="' + escapeHtml(region.id) + '-region-url">' + escapeHtml(T('url')) + '</label>'
                    + '<input type="text" class="rex-input" id="' + escapeHtml(region.id) + '-region-url" data-field="region-url" data-region-id="' + escapeHtml(region.id) + '" value="' + escapeHtml(region.url || '') + '" placeholder="' + escapeHtml(T('url_placeholder')) + '"></div>'
                    + '    </div>'
                    + '    <div class="vm-rg-fields vm-rg-fields--wide">'
                    + '<div><label class="vm-rg-label" for="' + escapeHtml(region.id) + '-region-info">' + escapeHtml(T('info')) + '</label>'
                    + '<input type="text" class="rex-input" id="' + escapeHtml(region.id) + '-region-info" data-field="region-info" data-region-id="' + escapeHtml(region.id) + '" value="' + escapeHtml(region.info || '') + '" placeholder="' + escapeHtml(T('info_placeholder')) + '"></div>'
                    + '    </div>'
                    + '    <div class="vm-rg-search">'
                    + '      <div class="vm-rg-fields vm-rg-fields--search">'
                    + '<div><label class="vm-rg-label" for="' + escapeHtml(region.id) + '-city-search">' + escapeHtml(T('search')) + '</label>'
                    + '<input type="text" class="rex-input" id="' + escapeHtml(region.id) + '-city-search" data-field="city-search" data-region-id="' + escapeHtml(region.id) + '" aria-describedby="' + escapeHtml(region.id) + '-search-hint" enterkeyhint="search" value="' + escapeHtml(region.search || '') + '" placeholder="' + escapeHtml(T('search_placeholder')) + '"></div>'
                    + '<div><label class="vm-rg-label" for="' + escapeHtml(region.id) + '-countrycodes">' + escapeHtml(T('countrycodes')) + '</label>'
                    + '<input type="text" class="rex-input" id="' + escapeHtml(region.id) + '-countrycodes" data-field="countrycodes" data-region-id="' + escapeHtml(region.id) + '" value="' + escapeHtml(region.countrycodes || '') + '" placeholder="' + escapeHtml(T('countrycodes_placeholder')) + '"></div>'
                    + '<div class="vm-rg-search-action"><button type="button" class="rex-button" data-variant="primary" data-action="search-city" data-region-id="' + escapeHtml(region.id) + '"' + (region.busy ? ' aria-disabled="true"' : '') + '>' + escapeHtml(T('search_start')) + '</button></div>'
                    + '      </div>'
                    + '      <p class="rex-u-text-muted rex-u-small" id="' + escapeHtml(region.id) + '-search-hint">' + escapeHtml(T('search_hint')) + '</p>'
                    + '      <div class="vm-rg-results" data-search-results="' + escapeHtml(region.id) + '"></div>'
                    + '    </div>'
                    + '    <div class="vm-rg-table-wrap vm-rg-cities" role="region" tabindex="0" aria-label="' + escapeHtml(T('for_item', T('cities_label'), title)) + '">'
                    + '      <table class="rex-table" data-density="compact">'
                    + '        <thead><tr><th scope="col">' + escapeHtml(T('col_area')) + '</th><th scope="col">' + escapeHtml(T('col_label')) + '</th><th scope="col">' + escapeHtml(T('col_style')) + '</th><th scope="col">' + escapeHtml(T('col_size')) + '</th><th scope="col">' + escapeHtml(T('col_active')) + '</th><th scope="col">' + escapeHtml(T('col_link')) + '</th><th scope="col">' + escapeHtml(T('col_info')) + '</th><th scope="col"><span class="rex-u-visually-hidden">' + escapeHtml(T('col_actions')) + '</span></th></tr></thead>'
                    + '        <tbody>' + cityRows + '</tbody>'
                    + '      </table>'
                    + '    </div>'
                    + '  </div>'
                    + '</section>';
            }).join('');

            state.regions.forEach(function (region) {
                var searchTarget = regionList.querySelector('[data-search-results="' + region.id + '"]');
                renderSearchResults(region, searchTarget);
            });
        }

        function findRegion(regionId) {
            return state.regions.find(function (item) {
                return item.id === regionId;
            }) || null;
        }

        function sanitizeRegionKeys() {
            state.regions.forEach(function (region, index) {
                var raw = String(region.key || '').toLowerCase().trim();
                raw = raw.replace(/[^a-z0-9_-]+/g, '-').replace(/(^-|-$)/g, '');
                if (!raw) {
                    var fallback = String(region.name || '').toLowerCase().trim();
                    fallback = fallback.replace(/[^a-z0-9_-]+/g, '-').replace(/(^-|-$)/g, '');
                    raw = fallback || ('region-' + (index + 1));
                }
                region.key = raw;
            });
        }

        function searchCities(region) {
            var query = String(region.search || '').trim();
            if (region.busy) {
                return;
            }
            if (query.length < 2) {
                region.searchResults = [];
                region.searchDone = false;
                region.busy = false;
                updateRegionSearchPanel(region);
                announce(T('search_too_short'));
                return;
            }

            region.busy = true;
            updateRegionSearchPanel(region);
            announce(T('searching'));

            var searchUrl = buildNominatimUrl('/search', {
                format: 'jsonv2',
                addressdetails: 1,
                extratags: 1,
                limit: 8,
                q: query,
                countrycodes: String(region.countrycodes || '').trim(),
            });

            fetch(buildProxyUrl(proxyBase, searchUrl), { credentials: 'same-origin' })
                .then(function (response) {
                    return response.json();
                })
                .then(function (data) {
                    var items = Array.isArray(data) ? data : [];
                    region.searchResults = items.map(function (entry) {
                        var address = entry && entry.address && typeof entry.address === 'object' ? entry.address : {};
                        var extratags = entry && entry.extratags && typeof entry.extratags === 'object' ? entry.extratags : {};
                        var candidate = {
                            name: String(entry.name || entry.display_name || T('place')),
                            display_name: String(entry.display_name || ''),
                            type: String(entry.type || ''),
                            class: String(entry.class || entry.category || ''),
                            addresstype: String(entry.addresstype || ''),
                            place_rank: Number(entry.place_rank || 0),
                            osm_type: normalizeOsmType(entry.osm_type || ''),
                            osm_id: Number(entry.osm_id || 0),
                            country_code: String(entry.country_code || address.country_code || '').trim().toUpperCase(),
                            country_code3: String(extratags['ISO3166-1:alpha3'] || '').trim().toUpperCase(),
                        };

                        candidate.isLargeArea = isCountryLikeResult(candidate);
                        return candidate;
                    }).filter(function (entry) {
                        return !!entry.osm_type && entry.osm_id > 0;
                    });
                })
                .catch(function (error) {
                    window.console.error(error);
                    region.searchResults = [];
                })
                .finally(function () {
                    region.busy = false;
                    region.searchDone = true;
                    updateRegionSearchPanel(region);
                    announce(region.searchResults.length ? T('results_label', region.searchResults.length) : T('search_none'));
                });
        }

        function addCityBoundary(region, searchItem) {
            if (!searchItem || !searchItem.osm_type || !searchItem.osm_id) {
                return;
            }

            region.busy = true;
            updateRegionSearchPanel(region);
            announce(T('boundary_loading', searchItem.name || T('place')));
            var addedName = '';
            var failed = false;

            var useLandSource = !!searchItem.isLargeArea && /^[A-Z]{3}$/.test(String(searchItem.country_code3 || '').trim().toUpperCase());
            var geometryPromise = useLandSource
                ? fetchCountryLandGeometry(proxyBase, searchItem)
                : fetchNominatimLookupGeometry(proxyBase, searchItem);

            geometryPromise
                .then(function (result) {
                    var entry = result.entry;
                    var geometry = result.geometry;
                    if (!geometry || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')) {
                        throw new Error(T('no_polygon'));
                    }

                    var geometryPointCount = countGeometryPoints(geometry);
                    var maxPoints = searchItem.isLargeArea ? 6000 : 16000;
                    if (geometryPointCount > maxPoints) {
                        geometry = simplifyGeometryToPointBudget(geometry, maxPoints);
                        geometryPointCount = countGeometryPoints(geometry);
                    }

                    if (geometryPointCount > 40000) {
                        failed = T('too_large', geometryPointCount);
                        return;
                    }

                    var alreadyExists = region.cities.some(function (city) {
                        return city.osm_type === searchItem.osm_type && city.osm_id === searchItem.osm_id;
                    });
                    if (alreadyExists) {
                        failed = T('already_added', searchItem.name || T('place'));
                        return;
                    }

                    var areaSqm = geometryAreaSqm(geometry);
                    var fallbackName = String(searchItem.name || (entry && entry.name) || T('place'));
                    var fallbackDisplayName = String(searchItem.display_name || (entry && entry.display_name) || fallbackName);
                    region.cities.push({
                        id: uid('city'),
                        name: fallbackName,
                        label: fallbackName,
                        display_name: fallbackDisplayName,
                        boundary_level: detectBoundaryLevelFromSearchItem(searchItem),
                        osm_type: searchItem.osm_type,
                        osm_id: searchItem.osm_id,
                        geometry: geometry,
                        url: '',
                        info: '',
                        area_km2: Number((areaSqm / 1000000).toFixed(3)),
                    });
                    addedName = fallbackName;
                })
                .catch(function (error) {
                    failed = T('boundary_failed');
                    window.console.error(error);
                })
                .finally(function () {
                    region.busy = false;
                    renderRegions();
                    sanitizeRegionKeys();
                    queueSync({ fit: true });
                    if (addedName) {
                        announce(T('boundary_added', addedName));
                        var newIndex = region.cities.length - 1;
                        focusSoon('[data-field="city-label"][data-region-id="' + region.id + '"][data-city-index="' + newIndex + '"]');
                    } else {
                        if (failed) {
                            showRegionError(region, failed);
                            announce(failed);
                        }
                        focusSoon('#' + region.id + '-city-search');
                    }
                });
        }

        function bindEvents() {
            if (addRegionButton) {
                addRegionButton.addEventListener('click', function () {
                    var region = createEmptyRegion();
                    state.regions.push(region);
                    renderRegions();
                    queueSync();
                    announce(T('region_added', state.regions.length));
                    focusSoon('#' + region.id + '-region-name');
                });
            }

            if (mapContainer) {
                mapContainer.addEventListener('click', function (event) {
                    var target = event.target;
                    if (!(target instanceof HTMLElement)) {
                        return;
                    }

                    var actionNode = target.closest('[data-action="enable-live-preview"]');
                    if (!(actionNode instanceof HTMLElement)) {
                        return;
                    }

                    enableLivePreview();
                    queueSync({ fit: true });
                });
            }

            [groupDescription, groupKeyInput, groupNameInput].forEach(function (input) {
                if (input) {
                    input.addEventListener('input', function () {
                        queueSync({ typing: true });
                    });
                }
            });

            if (geojsonDetails) {
                geojsonDetails.addEventListener('toggle', renderGeoJsonText);
            }

            if (form) {
                form.addEventListener('submit', function () {
                    state.description = groupDescription ? String(groupDescription.value || '') : '';
                    sanitizeRegionKeys();
                    writePayloadNow();
                });
            }

            regionList.addEventListener('input', function (event) {
                var target = event.target;
                if (!(target instanceof HTMLElement)) {
                    return;
                }

                var field = target.getAttribute('data-field');
                if (!field) {
                    return;
                }

                var regionId = target.getAttribute('data-region-id') || '';
                var region = findRegion(regionId);
                if (!region) {
                    return;
                }

                var shouldSync = true;

                if (field === 'region-name') {
                    region.name = target.value;
                } else if (field === 'region-label') {
                    region.label = target.value;
                } else if (field === 'region-key') {
                    region.key = target.value;
                } else if (field === 'region-color') {
                    region.color = ensureCssColor(target.value, '');
                    var pickerEl = regionList.querySelector('[data-field="region-color-picker"][data-region-id="' + region.id + '"]');
                    if (pickerEl && /^#[0-9a-fA-F]{6}$/.test(region.color)) {
                        pickerEl.value = region.color;
                    }
                } else if (field === 'region-color-picker') {
                    region.color = target.value;
                    var textEl = regionList.querySelector('[data-field="region-color"][data-region-id="' + region.id + '"]');
                    if (textEl) {
                        textEl.value = target.value;
                    }
                } else if (field === 'region-url') {
                    region.url = target.value;
                } else if (field === 'region-info') {
                    region.info = target.value;
                } else if (field === 'countrycodes') {
                    region.countrycodes = target.value;
                    shouldSync = false;
                } else if (field === 'city-search') {
                    region.search = target.value;
                    shouldSync = false;
                } else if (field === 'city-url' || field === 'city-info' || field === 'city-label' || field === 'city-level') {
                    var cityIndex = Number(target.getAttribute('data-city-index'));
                    if (!Number.isFinite(cityIndex) || cityIndex < 0 || cityIndex >= region.cities.length) {
                        return;
                    }

                    if (field === 'city-url') {
                        region.cities[cityIndex].url = target.value;
                    } else if (field === 'city-label') {
                        region.cities[cityIndex].label = target.value;
                    } else if (field === 'city-level') {
                        region.cities[cityIndex].boundary_level = normalizeBoundaryLevel(target.value);
                    } else {
                        region.cities[cityIndex].info = target.value;
                    }
                }

                if (shouldSync) {
                    sanitizeRegionKeys();
                    queueSync({ typing: true });
                }
            });

            regionList.addEventListener('change', function (event) {
                var target = event.target;
                if (!(target instanceof HTMLElement)) {
                    return;
                }

                if (target.getAttribute('data-field') === 'city-level') {
                    var regionIdLevel = target.getAttribute('data-region-id') || '';
                    var regionLevel = findRegion(regionIdLevel);
                    if (!regionLevel) {
                        return;
                    }

                    var cityLevelIndex = Number(target.getAttribute('data-city-index'));
                    if (!Number.isFinite(cityLevelIndex) || cityLevelIndex < 0 || cityLevelIndex >= regionLevel.cities.length) {
                        return;
                    }

                    regionLevel.cities[cityLevelIndex].boundary_level = normalizeBoundaryLevel(target.value);
                    queueSync();
                    return;
                }

                if (target.getAttribute('data-field') !== 'city-active') {
                    return;
                }

                var regionId = target.getAttribute('data-region-id') || '';
                var region = findRegion(regionId);
                if (!region) {
                    return;
                }

                var cityIndex = Number(target.getAttribute('data-city-index'));
                if (!Number.isFinite(cityIndex) || cityIndex < 0 || cityIndex >= region.cities.length) {
                    return;
                }

                region.cities[cityIndex].active = target.checked;

                var row = target.closest('tr');
                if (row) {
                    row.classList.toggle('vm-rg-inactive', !target.checked);
                }

                queueSync();
            });

            regionList.addEventListener('click', function (event) {
                var target = event.target;
                if (!(target instanceof HTMLElement)) {
                    return;
                }

                var actionNode = target.closest('[data-action]');
                if (!(actionNode instanceof HTMLElement)) {
                    return;
                }

                var action = actionNode.getAttribute('data-action');
                if (!action) {
                    return;
                }

                var regionId = actionNode.getAttribute('data-region-id') || '';
                var region = findRegion(regionId);
                if (!region) {
                    return;
                }

                if (action === 'remove-region') {
                    var removedTitle = regionTitle(region);
                    state.regions = state.regions.filter(function (entry) {
                        return entry.id !== region.id;
                    });
                    renderRegions();
                    queueSync({ fit: true });
                    announce(T('region_removed', removedTitle));
                    focusSoon('#vm-add-region');
                    return;
                }

                if (action === 'remove-city') {
                    var cityIndex = Number(actionNode.getAttribute('data-city-index'));
                    if (Number.isFinite(cityIndex) && cityIndex >= 0 && cityIndex < region.cities.length) {
                        var removed = region.cities.splice(cityIndex, 1)[0];
                        renderRegions();
                        queueSync({ fit: true });
                        announce(T('city_removed', removed.label || removed.name || T('place')));
                        var next = Math.min(cityIndex, region.cities.length - 1);
                        focusSoon(next >= 0
                            ? '[data-action="remove-city"][data-region-id="' + region.id + '"][data-city-index="' + next + '"]'
                            : '#' + region.id + '-city-search');
                    }
                    return;
                }

                if (action === 'show-all-cities') {
                    region.showAllCities = true;
                    renderRegions();
                    focusSoon('[data-field="city-label"][data-region-id="' + region.id + '"][data-city-index="' + MAX_VISIBLE_CITY_ROWS + '"]');
                    return;
                }

                if (action === 'search-city') {
                    searchCities(region);
                    return;
                }

                if (action === 'add-city') {
                    if (region.busy) {
                        return;
                    }
                    var resultIndex = Number(actionNode.getAttribute('data-result-index'));
                    if (Number.isFinite(resultIndex) && resultIndex >= 0 && resultIndex < region.searchResults.length) {
                        addCityBoundary(region, region.searchResults[resultIndex]);
                    }
                }
            });

            regionList.addEventListener('keydown', function (event) {
                var target = event.target;
                if (!(target instanceof HTMLElement)) {
                    return;
                }

                if (event.key !== 'Enter') {
                    return;
                }

                var field = target.getAttribute('data-field');
                if (field !== 'city-search') {
                    return;
                }

                event.preventDefault();

                var regionId = target.getAttribute('data-region-id') || '';
                var region = findRegion(regionId);
                if (!region) {
                    return;
                }

                region.search = target.value;
                searchCities(region);
            });
        }

        renderMapPlaceholder(T('preview_paused'));
        syncColorControlsFromState();
        syncOptimizeControlsFromState();
        bindColorControls();
        bindOptimizeControls();
        bindEvents();
        renderRegions();
        sanitizeRegionKeys();
        queueSync();

        if (state.regions.length === 0 && !initialGroupKey) {
            state.regions.push(createEmptyRegion());
            renderRegions();
            queueSync();
        }

        if (gatherStats(state).cityCount > 0) {
            renderMapPlaceholder(T('preview_paused_large'));
        }

        if (initialGroupKey && !dataLoadedFromApi) {
            loadGroupPayloadByApi(initialGroupKey);
        }
    }

    function boot() {
        var root = $('#vm-region-group-builder');
        if (!root) {
            return;
        }
        I18N = safeJsonParse(root.getAttribute('data-i18n'), {});

        // wait for the maps module (MapLibre)
        var ready = (window.VectorMaps && window.VectorMaps.ready) || Promise.resolve();
        ready.then(function () {
            maplibregl = (window.VectorMaps && window.VectorMaps.maplibregl) || window.maplibregl || null;
            createBuilder(root);
        });
    }

    // copy buttons (usage code in the list of groups): [data-maps-copy="text"]
    document.addEventListener('click', function (event) {
        var target = event.target;
        var button = target instanceof Element ? target.closest('[data-maps-copy]') : null;
        if (!button) {
            return;
        }
        var text = button.getAttribute('data-maps-copy') || '';
        var original = button.innerHTML;
        var label = button.getAttribute('aria-label') || '';

        function feedback(ok) {
            var status = document.getElementById('vm-rg-copy-status');
            if (status) {
                var texts = safeJsonParse(status.getAttribute('data-i18n'), {});
                status.textContent = String((ok ? texts.copied : texts.copy_failed) || '');
            }
            button.innerHTML = ok ? '<i class="rex-icon fa-solid fa-check" aria-hidden="true"></i>' : '<i class="rex-icon fa-solid fa-xmark" aria-hidden="true"></i>';
            button.setAttribute('aria-label', ok ? T('copied') : T('copy_failed'));
            window.setTimeout(function () {
                button.innerHTML = original;
                button.setAttribute('aria-label', label);
            }, 1200);
        }

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () { feedback(true); }, function () { feedback(false); });
        } else {
            feedback(false);
        }
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
