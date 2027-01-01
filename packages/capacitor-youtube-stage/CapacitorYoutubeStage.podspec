Pod::Spec.new do |s|
  s.name = 'CapacitorYoutubeStage'
  s.version = '1.0.0'
  s.summary = 'Capacitor local iOS plugin providing a persistent YouTube WKWebView, subtitle extraction, and Keychain storage.'
  s.license = 'MIT'
  s.homepage = 'https://example.com/youtube-learn-ipad'
  s.author = 'YouTubeLearn'
  s.source = { :path => '.' }
  s.source_files = 'ios/Sources/**/*.{swift,h,m,c,cc,mm,cpp}'
  s.ios.deployment_target = '14.0'
  s.swift_version = '5.9'
  s.dependency 'Capacitor'
  s.frameworks = 'WebKit', 'Security'
end
