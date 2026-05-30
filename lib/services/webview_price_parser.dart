import 'dart:async';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class _Price {
  final String store;
  final double? price;
  final String? url;
  const _Price(this.store, {this.price, this.url});
  bool get available => price != null;
}

class WebViewPriceParser {
  static const _ua =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';

  // Escape for single-quoted JS string literal
  static String _jsq(String s) =>
      s.replaceAll('\\', '\\\\').replaceAll("'", "\\'");

  // ─── Generic loader ─────────────────────────────────────────────────────
  static Future<_Price> _load(
    String store,
    String url,
    String js, {
    int delayMs = 2500,
  }) async {
    final done = Completer<_Price>();
    HeadlessInAppWebView? view;

    void finish(_Price p) {
      if (!done.isCompleted) done.complete(p);
      view?.dispose();
    }

    view = HeadlessInAppWebView(
      initialUrlRequest: URLRequest(url: WebUri(url)),
      initialSettings: InAppWebViewSettings(
        userAgent: _ua,
        javaScriptEnabled: true,
        domStorageEnabled: true,
      ),
      onConsoleMessage: (_, msg) {
        // ignore: avoid_print
        print('WebView[$store] JS: ${msg.message}');
      },
      onLoadStop: (ctrl, _) async {
        if (done.isCompleted) return;
        try {
          await Future.delayed(Duration(milliseconds: delayMs));
          final r = await ctrl.evaluateJavascript(source: js);
          if (r is Map && r['price'] != null) {
            finish(_Price(store,
                price: (r['price'] as num).toDouble(),
                url: r['url'] as String?));
          } else {
            // ignore: avoid_print
            print('WebView[$store]: нет цены, r=$r');
            finish(_Price(store));
          }
        } catch (e) {
          // ignore: avoid_print
          print('WebView[$store] js error: $e');
          finish(_Price(store));
        }
      },
      onReceivedError: (_, request, err) {
        if (request.isForMainFrame ?? false) {
          // ignore: avoid_print
          print('WebView[$store] load error: ${err.description}');
          finish(_Price(store));
        }
      },
    );

    await view.run();
    return done.future.timeout(
      const Duration(seconds: 45),
      onTimeout: () {
        // ignore: avoid_print
        print('WebView[$store] timeout');
        finish(_Price(store));
        return _Price(store);
      },
    );
  }

  // ─── ОМА (oma.by / Bitrix) ──────────────────────────────────────────────
  static Future<_Price> _oma(String q) => _load(
        'ОМА',
        'https://oma.by/search/?q=${Uri.encodeComponent(q)}',
        _bitrixJs(q, 'https://oma.by'),
        delayMs: 3000,
      );

  // ─── КСК (ksk.by) — two-step: load homepage → submit search form ─────
  static Future<_Price> _ksk(String q) async {
    final done = Completer<_Price>();
    HeadlessInAppWebView? view;
    var searchSubmitted = false;

    void finish(_Price p) {
      if (!done.isCompleted) done.complete(p);
      view?.dispose();
    }

    view = HeadlessInAppWebView(
      initialUrlRequest: URLRequest(url: WebUri('https://ksk.by/')),
      initialSettings: InAppWebViewSettings(
        userAgent: _ua,
        javaScriptEnabled: true,
        domStorageEnabled: true,
      ),
      onConsoleMessage: (_, msg) {
        // ignore: avoid_print
        print('WebView[КСК] JS: ${msg.message}');
      },
      onLoadStop: (ctrl, _) async {
        if (done.isCompleted) return;
        await Future.delayed(const Duration(milliseconds: 2500));
        try {
          if (!searchSubmitted) {
            // Find search input — skip contact/callback forms (have tel/email fields)
            final r = await ctrl.evaluateJavascript(source: '''
(function(){
  // Try Bitrix-specific search selectors first
  var inp=document.querySelector('#bx_searchform_input,input[name="q"],input[name="QUERY"],input[name="s"],input[type="search"]');
  if(inp){
    var form=inp.closest('form');
    if(form){
      inp.value='${_jsq(q)}';
      console.log('KSK: found search input name='+inp.name+' form='+form.action);
      form.submit();
      return 'submitted';
    }
  }
  // Fallback: any form without phone/email inputs (skip contact forms)
  var forms=document.querySelectorAll('form');
  for(var i=0;i<forms.length;i++){
    var f=forms[i];
    if(f.querySelector('input[name="tel"],input[name="phone"],input[name="email"],input[type="tel"],input[type="email"]'))continue;
    var ti=f.querySelector('input[type="text"]');
    if(!ti)continue;
    ti.value='${_jsq(q)}';
    console.log('KSK: fallback form action='+f.action);
    f.submit();
    return 'submitted';
  }
  console.log('KSK: no search form. forms='+forms.length+' all_inputs='+document.querySelectorAll('input').length);
  return 'no_form';
})()
''');
            if (r == 'submitted') {
              searchSubmitted = true;
            } else {
              finish(_Price('КСК'));
            }
          } else {
            // On search results page — extract price
            final r = await ctrl.evaluateJavascript(
                source: _bitrixJs(q, 'https://ksk.by'));
            if (r is Map && r['price'] != null) {
              finish(_Price('КСК',
                  price: (r['price'] as num).toDouble(),
                  url: r['url'] as String?));
            } else {
              // ignore: avoid_print
              print('WebView[КСК]: нет цены, r=$r');
              finish(_Price('КСК'));
            }
          }
        } catch (e) {
          // ignore: avoid_print
          print('WebView[КСК] js error: $e');
          finish(_Price('КСК'));
        }
      },
      onReceivedError: (_, request, err) {
        if (request.isForMainFrame ?? false) {
          // ignore: avoid_print
          print('WebView[КСК] load error: ${err.description}');
          finish(_Price('КСК'));
        }
      },
    );

    await view.run();
    return done.future.timeout(
      const Duration(seconds: 60),
      onTimeout: () {
        // ignore: avoid_print
        print('WebView[КСК] timeout');
        finish(_Price('КСК'));
        return _Price('КСК');
      },
    );
  }

  // ─── 6 элемент (6element.by / CS-Cart) ──────────────────────────────────
  static Future<_Price> _sixEl(String q) => _load(
        '6 элемент',
        'https://6element.by/index.php?dispatch=search.results'
            '&search%5Bquery%5D=${Uri.encodeComponent(q)}',
        _csCartJs(q, 'https://6element.by'),
        delayMs: 5000,
      );

  // ─── Bitrix JS: normalize х/x and comma/dot before matching ─────────────
  static String _bitrixJs(String q, String base) => '''
(function(){
  function norm(s){return s.toLowerCase().replace(/\\u0445/g,'x').replace(/,/g,'.');}
  var words=norm('${_jsq(q)}').split(/\\s+/).filter(function(w){return w.length>=2});
  var links=document.querySelectorAll('a[href]');
  for(var i=0;i<links.length;i++){
    var a=links[i];
    var href=a.getAttribute('href')||'';
    if(!/-\\d+-p(\\/|\\?|#|\$)/.test(href))continue;
    var img=a.querySelector('img[alt]');
    var name=norm(img?img.alt:a.textContent||'').trim();
    if(name.length<2)continue;
    if(!words.every(function(w){return name.indexOf(w)>=0}))continue;
    var el=a;
    for(var j=0;j<6;j++){
      el=el.parentElement;if(!el)break;
      var t=(el.innerText||'').replace(/[\\u00a0\\u202f]/g,' ');
      var m=t.match(/(\\d[\\d\\s]*)[\\.\\,](\\d{2})\\s*р(?:уб)?[.,]?/) ||
            t.match(/(\\d+)\\s*р(?:уб)?[.,]?(?!\\d)/);
      if(m){
        var price=parseFloat((m[1]||'0').replace(/\\s/g,'')+'.'+(m[2]||'00'));
        if(price<=0)continue;
        var full=href.startsWith('http')?href:'${_jsq(base)}'+href.split('?')[0];
        return{price:price,url:full};
      }
    }
  }
  var samples=[];var cnt=0;
  for(var si=0;si<links.length&&cnt<5;si++){
    var sl=links[si];var sh=sl.getAttribute('href')||'';
    if(!/-\\d+-p(\\/|\\?|#|\$)/.test(sh))continue;
    var si2=sl.querySelector('img[alt]');
    if(si2)samples.push(norm(si2.alt));cnt++;
  }
  console.log('Bitrix: title='+document.title+' links_p='+document.querySelectorAll('a[href*="-p"]').length+' words='+JSON.stringify(words)+' samples='+JSON.stringify(samples));
  return{price:null,url:null};
})()
''';

  // ─── CS-Cart JS ──────────────────────────────────────────────────────────
  static String _csCartJs(String q, String base) => '''
(function(){
  function norm(s){return s.toLowerCase().replace(/\\u0445/g,'x').replace(/,/g,'.');}
  var words=norm('${_jsq(q)}').split(/\\s+/).filter(function(w){return w.length>=2});
  var cards=document.querySelectorAll(
    '.ty-column3,.ty-column4,[class*="ty-product-list__item"],.ty-grid-list__item,.product-item');
  for(var i=0;i<cards.length;i++){
    var card=cards[i];
    var ta=card.querySelector('.product-title a,.ty-product-title a,h1 a,h2 a,h3 a');
    if(!ta)continue;
    var name=norm(ta.textContent||ta.getAttribute('title')||'').trim();
    if(!words.every(function(w){return name.indexOf(w)>=0}))continue;
    var pe=card.querySelector('.ty-price-num,bdi,.cm-reload-price');
    if(!pe)continue;
    var t=(pe.innerText||'').replace(/[\\u00a0\\u202f]/g,' ');
    var m=t.match(/(\\d[\\d\\s]*)[\\.\\,](\\d{2})/)||t.match(/(\\d+)/);
    if(!m)continue;
    var price=parseFloat((m[1]||'0').replace(/\\s/g,'')+'.'+(m[2]||'00'));
    if(price<=0)continue;
    var href=ta.getAttribute('href')||'';
    var full=href.startsWith('http')?href:'${_jsq(base)}'+href;
    return{price:price,url:full};
  }
  console.log('CS-Cart: title='+document.title+' href='+window.location.href+' all_a='+document.querySelectorAll('a[href]').length+' cards='+cards.length);
  return{price:null,url:null};
})()
''';

  // ─── Parse all three stores for a project ───────────────────────────────
  static Future<void> fetchForProject(
      String projectId, List<Map<String, dynamic>> items) async {
    final supabase = Supabase.instance.client;
    final now = DateTime.now().toIso8601String();

    for (final item in items) {
      final name = item['name'] as String;
      final id = item['id'] as String;

      // ignore: avoid_print
      print('WebView: parsing "$name"');
      final prices = await Future.wait([_oma(name), _ksk(name), _sixEl(name)]);

      await supabase.from('prices').upsert(
        prices
            .map((p) => {
                  'item_id': id,
                  'project_id': projectId,
                  'store': p.store,
                  'price': p.price,
                  'currency': 'BYN',
                  'url': p.url,
                  'available': p.available,
                  'updated_at': now,
                })
            .toList(),
        onConflict: 'item_id,store',
      );
    }
  }
}
