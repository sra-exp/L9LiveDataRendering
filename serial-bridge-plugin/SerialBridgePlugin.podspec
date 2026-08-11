Pod::Spec.new do |s|
  s.name = 'SerialBridgePlugin'
  s.version = '1.0.0'
  s.summary = 'USB serial plugin for Capacitor'
  s.license = 'MIT'
  s.homepage = 'https://example.local/serial-bridge-plugin'
  s.author = 'Team'
  s.source = { :git => 'https://example.local/serial-bridge-plugin.git', :tag => s.version.to_s }
  s.source_files = 'ios/Sources/SerialBridgePlugin/**/*.{swift,h,m,c,cc,mm,cpp}'
  s.ios.deployment_target = '15.0'
  s.dependency 'Capacitor'
end