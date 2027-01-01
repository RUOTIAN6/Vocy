Pod::Spec.new do |s|
  s.name = 'CapacitorYoutubeStage'
  s.version = '1.0.1'
  s.summary = 'Capacitor local iOS plugin providing a persistent YouTube WKWebView, subtitle extraction, and Keychain storage.'
  s.license = 'MIT'
  s.homepage = 'https://github.com/RUOTIAN6/Vocy'
  s.author = 'YouTubeLearn'
  s.source = { :path => '.' }
  s.source_files = 'ios/Sources/**/*.{swift,h,m,c,cc,mm,cpp}'
  s.ios.deployment_target = '13.0'
  s.swift_version = '5.1'
  s.dependency 'Capacitor'
  s.frameworks = 'WebKit', 'Security'
end
