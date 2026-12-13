import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';
import 'package:shared_preferences/shared_preferences.dart';

const navy = Color(0xFF102B55);
const orange = Color(0xFFF36B21);
const bg = Color(0xFFF3F6FA);

void main() => runApp(const LoyarDeliveryApp());

class LoyarDeliveryApp extends StatelessWidget {
  const LoyarDeliveryApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'LOYAR Delivery Staff', debugShowCheckedModeBanner: false,
    theme: ThemeData(useMaterial3: true, scaffoldBackgroundColor: bg,
      colorScheme: ColorScheme.fromSeed(seedColor: navy), appBarTheme: const AppBarTheme(backgroundColor: navy, foregroundColor: Colors.white)),
    home: const StaffGate(),
  );
}

class Api {
  static String base = 'http://localhost:8080';
  static String token = '';
  static Future<dynamic> call(String path, {String method='GET', Map<String,dynamic>? data, bool auth=true}) async {
    final uri = Uri.parse('$base/api$path');
    final headers = <String,String>{'Content-Type':'application/json'};
    if (auth && token.isNotEmpty) headers['Authorization'] = 'Bearer $token';
    final response = await (method=='GET'
      ? http.get(uri, headers: headers)
      : method=='POST' ? http.post(uri, headers: headers, body: jsonEncode(data ?? {}))
      : http.patch(uri, headers: headers, body: jsonEncode(data ?? {})));
    dynamic result;
    try { result = jsonDecode(response.body); } catch (_) { result = {}; }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(result is Map ? (result['error'] ?? 'Server error ${response.statusCode}') : 'Server error ${response.statusCode}');
    }
    return result;
  }
}

class StaffGate extends StatefulWidget { const StaffGate({super.key}); @override State<StaffGate> createState()=>_StaffGateState(); }
class _StaffGateState extends State<StaffGate> {
  final server=TextEditingController(text:Api.base), user=TextEditingController(), pass=TextEditingController(); bool busy=false;
  @override void initState(){super.initState(); _restore();}
  Future<void> _restore() async { final p=await SharedPreferences.getInstance(); final t=p.getString('staff_token')??''; final b=p.getString('staff_server')??Api.base; if(t.isNotEmpty){Api.token=t;Api.base=b; if(mounted) Navigator.pushReplacement(context,MaterialPageRoute(builder:(_)=>const Dashboard()));} }
  Future<void> login() async { setState(()=>busy=true); try { Api.base=server.text.trim().replaceAll(RegExp(r'/$'), ''); final r=await Api.call('/auth/login',method:'POST',auth:false,data:{'role':'staff','username':user.text.trim(),'password':pass.text}); Api.token=r['token']; final p=await SharedPreferences.getInstance(); await p.setString('staff_token',Api.token); await p.setString('staff_server',Api.base); if(!mounted)return; Navigator.pushReplacement(context,MaterialPageRoute(builder:(_)=>const Dashboard())); } catch(e){ if(mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(e.toString()))); } finally {if(mounted)setState(()=>busy=false);} }
  @override Widget build(BuildContext context)=>Scaffold(body:SafeArea(child:Center(child:SingleChildScrollView(padding:const EdgeInsets.all(24),child:ConstrainedBox(constraints:const BoxConstraints(maxWidth:440),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    const SizedBox(height:20),const Icon(Icons.local_shipping_rounded,size:76,color:navy),const SizedBox(height:10),const Text('LOYAR',textAlign:TextAlign.center,style:TextStyle(fontSize:34,fontWeight:FontWeight.w900,color:navy,letterSpacing:3)),const Text('DELIVERY STAFF',textAlign:TextAlign.center,style:TextStyle(color:orange,fontWeight:FontWeight.bold,letterSpacing:2)),const SizedBox(height:36),
    TextField(controller:server,decoration:const InputDecoration(labelText:'Backend server URL',hintText:'http://localhost:8080',prefixIcon:Icon(Icons.dns_outlined),border:OutlineInputBorder())),const SizedBox(height:14),TextField(controller:user,decoration:const InputDecoration(labelText:'Staff username',prefixIcon:Icon(Icons.person_outline),border:OutlineInputBorder())),const SizedBox(height:14),TextField(controller:pass,obscureText:true,onSubmitted:(_)=>login(),decoration:const InputDecoration(labelText:'Password',prefixIcon:Icon(Icons.lock_outline),border:OutlineInputBorder())),const SizedBox(height:22),FilledButton(onPressed:busy?null:login,style:FilledButton.styleFrom(backgroundColor:navy,padding:const EdgeInsets.all(16)),child:Text(busy?'Please wait…':'LOGIN')),
    const SizedBox(height:14),const Text('Admin က ဖန်တီးပေးထားသော Staff username / password ကို အသုံးပြုပါ။',textAlign:TextAlign.center,style:TextStyle(color:Colors.black54)),
  ]))))));
}

class Dashboard extends StatefulWidget { const Dashboard({super.key}); @override State<Dashboard> createState()=>_DashboardState(); }
class _DashboardState extends State<Dashboard> {
  Map<String,dynamic> summary={}; List<dynamic> orders=[]; bool loading=true; int tab=0;
  @override void initState(){super.initState();refresh();}
  Future<void> refresh() async { try { final r=await Future.wait([Api.call('/staff/summary'),Api.call('/orders')]); if(!mounted)return; setState(() { summary=Map<String,dynamic>.from(r[0]); orders=List<dynamic>.from(r[1]); loading=false; }); } catch(e){if(mounted){setState(()=>loading=false); ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(e.toString())));}} }
  int n(String k)=>((summary[k]??0) as num).toInt(); String money(dynamic x)=>'${(x??0).toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'),(_)=>',')} MMK';
  Future<void> logout() async {final p=await SharedPreferences.getInstance();await p.remove('staff_token');Api.token='';if(mounted)Navigator.pushAndRemoveUntil(context,MaterialPageRoute(builder:(_)=>const StaffGate()),(_)=>false);}
  @override
  Widget build(BuildContext context) {
    final pages = [_home(), _jobs(), const StaffRateCalculatorPage(), _profile()];
    return Scaffold(
      appBar: AppBar(title: const Text('LOYAR Delivery'), elevation: 0,
        actions: [IconButton(onPressed: refresh, icon: const Icon(Icons.refresh)), IconButton(onPressed: logout, icon: const Icon(Icons.logout))]),
      body: SafeArea(child: loading ? const Center(child: CircularProgressIndicator()) : SizedBox.expand(child: Align(alignment: Alignment.topCenter, child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 480), child: RefreshIndicator(onRefresh: refresh, child: pages[tab]))))),
      bottomNavigationBar: SafeArea(top: false, child: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 480), child: NavigationBar(height: 64, selectedIndex: tab, onDestinationSelected: (i) => setState(() => tab = i), destinations: const [
        NavigationDestination(icon: Icon(Icons.dashboard_outlined), label: 'ပင်မ'),
        NavigationDestination(icon: Icon(Icons.assignment_outlined), label: 'ပစ္စည်းစာရင်း'),
        NavigationDestination(icon: Icon(Icons.calculate_outlined), label: 'ကျသင့်ငွေတွက်ရန်'),
        NavigationDestination(icon: Icon(Icons.person_outline), label: 'ပရိုဖိုင်'),
      ])))),
    );
  }
  Widget _home()=>LayoutBuilder(builder:(context,box){final compact=box.maxHeight<560;final pad=compact?8.0:11.0;return ListView(padding:EdgeInsets.all(pad),children:[
    Text('မင်္ဂလာပါ၊ ${summary['name']??'Delivery Staff'}',style:TextStyle(fontSize:compact?16:19,fontWeight:FontWeight.bold,color:navy)),
    SizedBox(height:compact?2:4),Text('ဒီနေ့လုပ်ငန်းအခြေအနေ',style:TextStyle(fontSize:compact?11:13)),SizedBox(height:compact?7:10),
    Container(padding:EdgeInsets.symmetric(horizontal:14,vertical:compact?9:13),decoration:BoxDecoration(color:navy,borderRadius:BorderRadius.circular(16)),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text('ရုံးသို့ အပ်ရန် ကျန်ငွေ',style:TextStyle(color:Colors.white70,fontSize:compact?11:13)),SizedBox(height:compact?2:5),Text(money(summary['balance']),style:TextStyle(color:Colors.white,fontSize:compact?23:27,fontWeight:FontWeight.w900)),SizedBox(height:compact?2:5),Text('ကောက်ခံစုစုပေါင်း ${money(summary['codCollected'])}  ·  ရုံးလက်ခံပြီး ${money(summary['deposited'])}',style:TextStyle(color:Colors.white70,fontSize:compact?9:11),maxLines:1,overflow:TextOverflow.ellipsis)])),
    SizedBox(height:compact?8:12),GridView.count(shrinkWrap:true,physics:const NeverScrollableScrollPhysics(),crossAxisCount:2,childAspectRatio:compact?2.65:2.5,crossAxisSpacing:8,mainAxisSpacing:8,children:[_stat('Delivery Way',n('total'),Icons.local_shipping,compact),_stat('Pickup Way',n('pickupWays'),Icons.inventory_2,compact),_stat('လက်ခံရန်',n('pending'),Icons.pending_actions,compact),_stat('Delivered',n('delivered'),Icons.check_circle,compact)]),
    SizedBox(height:compact?8:12),SizedBox(height:compact?36:42,child:FilledButton.icon(onPressed:()=>setState(()=>tab=1),icon:const Icon(Icons.list_alt,size:18),label:const Text('အလုပ်စာရင်း ကြည့်ရန်')))
  ]);});
  Widget _stat(String label,int value,IconData icon,bool compact)=>Container(padding:EdgeInsets.symmetric(horizontal:compact?9:12,vertical:compact?6:9),decoration:BoxDecoration(color:Colors.white,borderRadius:BorderRadius.circular(13)),child:Row(children:[Icon(icon,color:orange,size:compact?21:24),SizedBox(width:compact?6:8),Expanded(child:Column(crossAxisAlignment:CrossAxisAlignment.start,mainAxisAlignment:MainAxisAlignment.center,children:[Text('$value',style:TextStyle(fontSize:compact?18:21,fontWeight:FontWeight.bold,color:navy)),Text(label,style:TextStyle(fontSize:compact?10:11,color:Colors.black54),maxLines:1,overflow:TextOverflow.ellipsis)]))]));
  Widget _jobs()=>ListView(padding:const EdgeInsets.all(14),children:[const Text('Pickup / Delivery အလုပ်များ',style:TextStyle(fontSize:20,fontWeight:FontWeight.bold,color:navy)),const SizedBox(height:12),...orders.map((o)=>JobCard(order:Map<String,dynamic>.from(o),onChanged:refresh))]);
  Widget _profile()=>ListView(padding:const EdgeInsets.all(16),children:[const Text('ပရိုဖိုင်',style:TextStyle(fontSize:22,fontWeight:FontWeight.bold,color:navy)),const SizedBox(height:14),Card(color:Colors.white,child:ListTile(leading:const CircleAvatar(backgroundColor:Color(0xFFFFE7DC),child:Icon(Icons.person,color:orange)),title:Text(summary['name']?.toString()??'Delivery Staff'),subtitle:Text('ဝန်ထမ်းအကောင့် · ${Api.base}'))),const SizedBox(height:14),const Text('ငွေစာရင်းအကျဉ်း',style:TextStyle(fontWeight:FontWeight.bold,fontSize:17)),_ledgerRow('ကောက်ခံစုစုပေါင်း',summary['codCollected']),_ledgerRow('ရုံးသို့ အပ်ပြီး',summary['deposited']),_ledgerRow('ရုံးသို့ အပ်ရန် ကျန်ငွေ',summary['balance']),const SizedBox(height:16),OutlinedButton.icon(onPressed:refresh,icon:const Icon(Icons.refresh),label:const Text('အချက်အလက် ပြန်လည်ရယူရန်')),FilledButton.icon(onPressed:logout,icon:const Icon(Icons.logout),label:const Text('အကောင့်မှ ထွက်ရန်'),style:FilledButton.styleFrom(backgroundColor:orange))]);
  Widget _ledger()=>ListView(padding:const EdgeInsets.fromLTRB(14,14,14,20),physics:const AlwaysScrollableScrollPhysics(),children:[const Text('ငွေစာရင်း',style:TextStyle(fontSize:22,fontWeight:FontWeight.bold,color:navy)),const SizedBox(height:14),_ledgerRow('COD + Delivery / Merchant မှ ကောက်ခံငွေ',summary['codCollected']),_ledgerRow('ရုံးသို့ အပ်ပြီး',summary['deposited']),Container(margin:const EdgeInsets.only(top:10),padding:const EdgeInsets.all(18),decoration:BoxDecoration(color:navy,borderRadius:BorderRadius.circular(16)),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[const Text('ရုံးသို့ အပ်ရန် ကျန်ငွေ',style:TextStyle(color:Colors.white70)),Text(money(summary['balance']),style:const TextStyle(color:Colors.white,fontSize:28,fontWeight:FontWeight.bold))])),const SizedBox(height:18),const Text('ရုံးသို့ ငွေအပ်ခြင်းကို Admin က စစ်ဆေးပြီး လက်ခံမှသာ လက်ကျန်ငွေမှ နုတ်ယူပါမည်။',style:TextStyle(color:Colors.black54))]);
  Widget _ledgerRow(String label,dynamic amount)=>Card(color:Colors.white,child:ListTile(title:Text(label),trailing:Text(money(amount),style:const TextStyle(fontWeight:FontWeight.bold,color:navy))));
}

class StaffRateCalculatorPage extends StatefulWidget { const StaffRateCalculatorPage({super.key}); @override State<StaffRateCalculatorPage> createState()=>_StaffRateCalculatorPageState(); }
class _StaffRateCalculatorPageState extends State<StaffRateCalculatorPage> {
  List<dynamic> pickups=[], deliveries=[], rates=[]; String? pickupId, deliveryId;
  final weightController=TextEditingController(text:'1'); bool busy=true; num? fee; String? error;
  @override void initState(){super.initState(); loadRates();}
  @override void dispose(){weightController.dispose();super.dispose();}
  Future<void> loadRates() async {
    setState(()=>busy=true);
    try {
      final data=await Api.call('/public/townships',auth:false);
      if(!mounted)return;
      setState(() { pickups=List<dynamic>.from(data['pickup']??[]); deliveries=List<dynamic>.from(data['delivery']??[]); rates=List<dynamic>.from(data['rates']??[]); if(pickupId==null||!pickups.any((x)=>x['id'].toString()==pickupId))pickupId=null; if(deliveryId==null||!deliveries.any((x)=>x['id'].toString()==deliveryId))deliveryId=null; busy=false; fee=null; error=null; });
    } catch(e) {if(mounted)setState((){busy=false;error='ဈေးနှုန်းအချက်အလက် ရယူမရပါ။ Internet နှင့် Backend ကို စစ်ဆေးပါ။';});}
  }
  String money(num x)=>'${x.toStringAsFixed(0).replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'),(_)=>',')} MMK';
  void calculate(){
    final w=num.tryParse(weightController.text.trim());
    if(pickupId==null||deliveryId==null){setState(()=>error='လာယူမည့်နှင့် ပို့မည့် မြို့နယ်ကို ရွေးပါ။');return;}
    if(w==null||w<=0){setState(()=>error='အလေးချိန်ကို မှန်ကန်စွာ ထည့်ပါ။');return;}
    final matches=rates.where((r)=>r['pickupId'].toString()==pickupId&&r['deliveryId'].toString()==deliveryId);
    if(matches.isEmpty){setState(() { fee=null; error='ဤလမ်းကြောင်းအတွက် Admin မှ ဈေးနှုန်း မသတ်မှတ်ရသေးပါ။'; });return;}
    final r=Map<String,dynamic>.from(matches.first); final base=(r['baseKg'] as num?)??1; final extra=(r['extraKgFee'] as num?)??0; final amount=(r['amount'] as num?)??0;
    final total=amount+(w>base?((w-base).ceil()*extra):0); setState(() { fee=total; error=null; });
  }
  @override Widget build(BuildContext context)=>RefreshIndicator(onRefresh:loadRates,child:ListView(padding:const EdgeInsets.all(18),children:[
    const Text('ကျသင့်ငွေတွက်ရန်',style:TextStyle(fontSize:22,fontWeight:FontWeight.bold,color:navy)),const SizedBox(height:6),const Text('Admin သတ်မှတ်ထားသော လမ်းကြောင်းဈေးနှုန်းအတိုင်း တွက်ချက်ပေးပါမည်။',style:TextStyle(color:Colors.black54)),const SizedBox(height:18),
    Card(color:Colors.white,shape:RoundedRectangleBorder(borderRadius:BorderRadius.circular(18)),child:Padding(padding:const EdgeInsets.all(18),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      const Text('လာယူမည့် မြို့နယ်',style:TextStyle(fontWeight:FontWeight.bold)),const SizedBox(height:7),DropdownButtonFormField<String>(value:pickupId,decoration:const InputDecoration(filled:true,fillColor:Color(0xFFF1F2F4),border:OutlineInputBorder(borderSide:BorderSide.none)),items:pickups.map((x)=>DropdownMenuItem<String>(value:x['id'].toString(),child:Text(x['name'].toString()))).toList(),onChanged:busy?null:(v)=>setState(() { pickupId=v; fee=null; })),
      const SizedBox(height:18),const Text('ပို့ဆောင်မည့် မြို့နယ်',style:TextStyle(fontWeight:FontWeight.bold)),const SizedBox(height:7),DropdownButtonFormField<String>(value:deliveryId,decoration:const InputDecoration(filled:true,fillColor:Color(0xFFF1F2F4),border:OutlineInputBorder(borderSide:BorderSide.none)),items:deliveries.map((x)=>DropdownMenuItem<String>(value:x['id'].toString(),child:Text(x['name'].toString()))).toList(),onChanged:busy?null:(v)=>setState(() { deliveryId=v; fee=null; })),
      const SizedBox(height:18),const Text('အလေးချိန် (Kg)',style:TextStyle(fontWeight:FontWeight.bold)),const SizedBox(height:7),TextField(controller:weightController,keyboardType:const TextInputType.numberWithOptions(decimal:true),decoration:const InputDecoration(hintText:'1',border:OutlineInputBorder())),
      const SizedBox(height:20),SizedBox(height:54,child:FilledButton(onPressed:busy?null:calculate,style:FilledButton.styleFrom(backgroundColor:orange),child:const Text('ကျသင့်ငွေတွက်မည်',style:TextStyle(fontSize:17,fontWeight:FontWeight.bold)))),
      if(busy)const Padding(padding:EdgeInsets.only(top:14),child:Center(child:CircularProgressIndicator())),if(error!=null)Padding(padding:const EdgeInsets.only(top:14),child:Text(error!,style:const TextStyle(color:Colors.red,fontWeight:FontWeight.w600))),
      if(fee!=null)Container(margin:const EdgeInsets.only(top:18),padding:const EdgeInsets.all(16),decoration:BoxDecoration(color:const Color(0xFFFFF1E9),borderRadius:BorderRadius.circular(14)),child:Column(children:[const Text('ကျသင့်ငွေ',style:TextStyle(color:Colors.black54)),const SizedBox(height:5),Text(money(fee!),style:const TextStyle(fontSize:27,fontWeight:FontWeight.w900,color:orange))])),
      const SizedBox(height:10),TextButton.icon(onPressed:loadRates,icon:const Icon(Icons.refresh),label:const Text('Admin ဈေးနှုန်းအသစ် ပြန်စစ်ရန်')),
    ]))),
  ]));
}

class JobCard extends StatefulWidget {final Map<String,dynamic> order;final VoidCallback onChanged;const JobCard({super.key,required this.order,required this.onChanged});@override State<JobCard> createState()=>_JobCardState();}
class _JobCardState extends State<JobCard>{bool busy=false;String money(dynamic x)=>'${(x??0).toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'),(_)=>',')} MMK';
 Future<void> action(String path,Map<String,dynamic> data,{String method='PATCH'})async{setState(()=>busy=true);try{await Api.call(path,method:method,data:data);widget.onChanged();}catch(e){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(e.toString())));}finally{if(mounted)setState(()=>busy=false);}}
 Future<void> editAddress()async{final c=TextEditingController(text:widget.order['addressText']??widget.order['deliveryAddress']??'');await showModalBottomSheet(context:context,isScrollControlled:true,builder:(ctx)=>Padding(padding:EdgeInsets.fromLTRB(18,18,18,MediaQuery.of(ctx).viewInsets.bottom+18),child:Column(mainAxisSize:MainAxisSize.min,children:[const Text('လိပ်စာ ပြင်ဆင်ရန်',style:TextStyle(fontSize:18,fontWeight:FontWeight.bold)),const SizedBox(height:12),TextField(controller:c,maxLines:5,decoration:const InputDecoration(border:OutlineInputBorder(),hintText:'အိမ်အမှတ်၊ လမ်း၊ မြို့နယ်၊ မြို့')),const SizedBox(height:12),Row(children:[Expanded(child:OutlinedButton.icon(onPressed:()async{try{final x=await ImagePicker().pickImage(source:ImageSource.camera,imageQuality:85);if(x==null)return;final recognizer=TextRecognizer(script:TextRecognitionScript.latin);final result=await recognizer.processImage(InputImage.fromFilePath(x.path));await recognizer.close();c.text=result.text;}catch(e){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text('Camera/OCR မရပါ: $e')));}},icon:const Icon(Icons.camera_alt),label:const Text('ဓာတ်ပုံရိုက် + OCR'))),const SizedBox(width:8),Expanded(child:FilledButton(onPressed:()async{await action('/orders/${widget.order['id']}',{'addressText':c.text.trim()},method:'PATCH');if(ctx.mounted)Navigator.pop(ctx);},child:const Text('သိမ်းမည်')))])])));}
 @override Widget build(BuildContext context){final o=widget.order;final id=o['id'];final isPickup=o['pickupAssignedStaffId']!=null;final accepted=isPickup?o['pickupAssignmentStatus']=='accepted':o['assignmentStatus']=='accepted';final status=o['status']??'';final expected=(o['codAmount'] as num? ??0)+(o['deliveryFeePaidBySender']==true?0:(o['deliveryFee'] as num? ??0));return Card(color:Colors.white,margin:const EdgeInsets.only(bottom:12),shape:RoundedRectangleBorder(borderRadius:BorderRadius.circular(16)),child:Padding(padding:const EdgeInsets.all(15),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Row(children:[Expanded(child:Text(o['tracking']??'No tracking',style:const TextStyle(fontWeight:FontWeight.bold,color:navy,fontSize:16))),_pill(status)]),const SizedBox(height:8),Text('${o['sender']??'-'}  →  ${o['receiver']??'လက်ခံသူ မဖြည့်ရသေး'}',style:const TextStyle(fontWeight:FontWeight.w600)),Text('${o['pickupTownship']??''} → ${o['deliveryTownship']??''}',style:const TextStyle(color:Colors.black54)),const SizedBox(height:6),Text('လိပ်စာ: ${o['addressText']??o['deliveryAddress']??'မဖြည့်ရသေး'}'),Text('ဖုန်း: ${o['receiverPhone']??o['phone']??'-'}'),const Divider(),Text('COD ${money(o['codAmount'])}  +  Delivery ${money(o['deliveryFee'])}',style:const TextStyle(fontWeight:FontWeight.w600)),Text('လက်ခံသူထံမှ ကောက်ရန် ${money(expected)}',style:const TextStyle(color:orange,fontWeight:FontWeight.bold)),Wrap(spacing:8,runSpacing:6,children:[OutlinedButton.icon(onPressed:busy?null:editAddress,icon:const Icon(Icons.edit_location_alt),label:const Text('လိပ်စာ / OCR')),if(isPickup&&o['pickupAssignmentStatus']!='accepted')FilledButton(onPressed:busy?null:()=>action('/pickup-groups/assignment',{'groupId':o['groupId'],'action':'accepted'}),child:const Text('Pickup လက်ခံ')),if(isPickup&&accepted&&(status=='Order Create'||status=='To Assign'))FilledButton(onPressed:busy?null:()=>action('/pickup-groups/confirm',{'groupId':o['groupId']}),child:const Text('Pickup အတည်ပြု')),if(!isPickup&&!accepted)FilledButton(onPressed:busy?null:()=>action('/orders/$id/assignment',{'action':'accepted'}),child:const Text('Delivery လက်ခံ')),if(!isPickup&&accepted&&status=='To Ship')FilledButton(onPressed:busy?null:()=>action('/orders/$id/status',{'status':'Ship','codCollected':o['codCollected']??0}),child:const Text('Ship')),if(!isPickup&&accepted&&status=='Ship')FilledButton(onPressed:busy?null:()=>_collect(expected),child:const Text('Delivered + ငွေကောက်'))])])));}
 Widget _pill(String s)=>Container(padding:const EdgeInsets.symmetric(horizontal:9,vertical:5),decoration:BoxDecoration(color:orange.withOpacity(.12),borderRadius:BorderRadius.circular(20)),child:Text(s,style:const TextStyle(color:orange,fontSize:11,fontWeight:FontWeight.bold)));
 Future<void> _collect(num expected)async{final c=TextEditingController(text:expected.toStringAsFixed(0));final ok=await showDialog<bool>(context:context,builder:(d)=>AlertDialog(title:const Text('ကောက်ခံငွေ အတည်ပြုရန်'),content:TextField(controller:c,keyboardType:TextInputType.number,decoration:InputDecoration(labelText:'ကောက်ခံရရှိငွေ (MMK) · မျှော်မှန်း ${money(expected)}')),actions:[TextButton(onPressed:()=>Navigator.pop(d,false),child:const Text('မလုပ်တော့')),FilledButton(onPressed:()=>Navigator.pop(d,true),child:const Text('အတည်ပြု'))]));if(ok==true){final n=num.tryParse(c.text)??-1;if(n<0)return;await action('/orders/${widget.order['id']}/status',{'status':'Delivered','codCollected':n});}}
}
