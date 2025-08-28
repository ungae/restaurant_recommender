import React, { useState, useEffect, useRef, useCallback } from 'react';
import './App.css';

function App() {
  const restaurantListRef = useRef([]);
  const [recommendedRest, setRecommendedRest] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('any');
  const [searchQuery, setSearchQuery] = useState('');
  const [displayAddress, setDisplayAddress] = useState('위치 자동 감지 중...');
  const [suggestions, setSuggestions] = useState([]);
  const [isSuggestionsVisible, setIsSuggestionsVisible] = useState(false);

  const fetchTimeoutRef = useRef(null);
  const debounceTimeoutRef = useRef(null);
  const searchWrapperRef = useRef(null);

  const fetchRestaurants = useCallback((lat, lng) => {
    const { kakao } = window;
    setIsLoading(true);
    setError(null);
    setRecommendedRest(null);

    const places = new kakao.maps.services.Places();
    const coords = new kakao.maps.LatLng(lat, lng);

    const callback = (result, status) => {
      clearTimeout(fetchTimeoutRef.current);
      if (status === kakao.maps.services.Status.OK) {
        const sorted = result.map(r => ({...r, distance: Number(r.distance)}))
                             .sort((a, b) => a.distance - b.distance);
        restaurantListRef.current = sorted;
      } else {
        setError("주변 맛집 정보를 불러오는 데 실패했습니다.");
        restaurantListRef.current = [];
      }
      setIsLoading(false);
    };

    fetchTimeoutRef.current = setTimeout(() => {
      setError("요청 시간이 초과되었습니다. 네트워크를 확인해주세요.");
      setIsLoading(false);
    }, 20000);

    places.keywordSearch('맛집', callback, { location: coords, radius: 2000 });
  }, []);

  const getAddressFromCoords = useCallback((lat, lng, onSuccess) => {
    const { kakao } = window;
    const geocoder = new kakao.maps.services.Geocoder();
    geocoder.coord2Address(lng, lat, (result, status) => {
      if (status === kakao.maps.services.Status.OK) {
        const addr = result[0].road_address ? result[0].road_address.address_name : result[0].address.address_name;
        setDisplayAddress(addr);
        if (onSuccess) onSuccess(lat, lng);
      }
    });
  }, []);

  const handleSetCurrentLocation = useCallback(() => {
    setIsLoading(true);
    setDisplayAddress('위치 자동 감지 중...');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        if (window.kakao && window.kakao.maps) {
            getAddressFromCoords(latitude, longitude, fetchRestaurants);
        } else {
            const script = document.querySelector("script[src*='dapi.kakao.com']");
            script.onload = () => getAddressFromCoords(latitude, longitude, fetchRestaurants);
        }
      },
      (err) => {
        setError(`자동 위치 감지에 실패했습니다: ${err.message} 수동으로 검색해주세요.`);
        setDisplayAddress('위치 감지 실패');
        setIsLoading(false);
      }
    );
  }, [getAddressFromCoords, fetchRestaurants]);

  useEffect(() => {
    handleSetCurrentLocation();

    const handleClickOutside = (event) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(event.target)) {
        setIsSuggestionsVisible(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      clearTimeout(fetchTimeoutRef.current);
    };
  }, [handleSetCurrentLocation]);

  const handleQueryChange = (e) => {
    const query = e.target.value;
    setSearchQuery(query);
    
    if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
    }

    if (!query.trim()) {
        setSuggestions([]);
        setIsSuggestionsVisible(false);
        return;
    }

    debounceTimeoutRef.current = setTimeout(() => {
        const { kakao } = window;
        const places = new kakao.maps.services.Places();
        places.keywordSearch(query, (data, status) => {
            if (status === kakao.maps.services.Status.OK) {
                setSuggestions(data);
                setIsSuggestionsVisible(true);
            }
        });
    }, 300);
  };

  const handleSuggestionClick = (place) => {
    setSearchQuery(place.place_name);
    setSuggestions([]);
    setIsSuggestionsVisible(false);
    setDisplayAddress(place.place_name);
    fetchRestaurants(place.y, place.x);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setIsSuggestionsVisible(false);
    if (!searchQuery.trim()) return;

    const { kakao } = window;
    const geocoder = new kakao.maps.services.Geocoder();
    geocoder.addressSearch(searchQuery, (result, status) => {
      if (status === kakao.maps.services.Status.OK) {
        handleSuggestionClick(result[0]);
      } else {
        setError(`'${searchQuery}'에 대한 검색 결과가 없습니다.`);
      }
    });
  };

  const handleRecommendClick = () => {
    setRecommendedRest(null);
    const fullList = restaurantListRef.current;
    if (fullList.length === 0) {
      setError("추천할 맛집이 없습니다. 다른 위치를 검색해보세요.");
      return;
    }
    let pool = (filter === 'distance') ? fullList.slice(0, 5) : fullList;
    if (pool.length === 0) {
      setError("선택된 필터에 해당하는 맛집이 없습니다.");
      return;
    }
    setTimeout(() => {
      const randomIndex = Math.floor(Math.random() * pool.length);
      setRecommendedRest(pool[randomIndex]);
    }, 300);
  };

  return (
    <div className="container">
      <header>
        <h1>오늘 뭐 먹지?</h1>
        <div className="search-wrapper" ref={searchWrapperRef}>
            <form className="search-container" onSubmit={handleSearchSubmit}>
              <input 
                type="text" 
                placeholder="'부천시립도서관' 또는 '강남역' 처럼 검색" 
                value={searchQuery}
                onChange={handleQueryChange}
                onFocus={() => setIsSuggestionsVisible(true)}
                autoComplete="off"
              />
              <button type="submit">검색</button>
            </form>
            {isSuggestionsVisible && suggestions.length > 0 && (
                <ul className="suggestions-list">
                    {suggestions.map(place => (
                        <li key={place.id} onMouseDown={() => handleSuggestionClick(place)}>
                            {place.place_name}
                        </li>
                    ))}
                </ul>
            )}
        </div>
        <div className="location-container">
          <p className="location-display">현재 기준 위치: <strong>{displayAddress}</strong></p>
          <button onClick={handleSetCurrentLocation} className="current-location-btn">현 위치로 설정</button>
        </div>
      </header>
      <main>
        {isLoading ? (
          <h1>맛집 정보 불러오는 중...</h1>
        ) : error ? (
          <div className="error-box"><h1>오류</h1><p>{error}</p></div>
        ) : (
          <>
            <div className="filter-buttons">
              <button onClick={() => setFilter('distance')} className={filter === 'distance' ? 'active' : ''}>가까운 곳</button>
              <button onClick={() => setFilter('any')} className={filter === 'any' ? 'active' : ''}>상관없음</button>
            </div>
            <button onClick={handleRecommendClick} className="recommend-button">
              &#x1F374; 랜덤 맛집 추천! &#x1F374;
            </button>
            {recommendedRest && (
              <div className="restaurant-item recommended-fade-in">
                <h2>{recommendedRest.place_name}</h2>
                <p><strong>주소:</strong> {recommendedRest.road_address_name || recommendedRest.address_name}</p>
                <p><strong>카테고리:</strong> {recommendedRest.category_name}</p>
                <p><strong>거리:</strong> {recommendedRest.distance}m</p>
                <a href={recommendedRest.place_url} target="_blank" rel="noopener noreferrer">카카오맵에서 보기</a>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
