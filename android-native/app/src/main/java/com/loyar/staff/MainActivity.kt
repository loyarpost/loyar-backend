package com.loyar.staff
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.Executors

private const val API = "https://loyar-backend.loyarpost.workers.dev"
private val Orange = Color(0xFFF47B20)
private val pool = Executors.newSingleThreadExecutor()

class MainActivity : ComponentActivity() {
 override fun onCreate(savedInstanceState: Bundle?) {
  super.onCreate(savedInstanceState)
  val prefs = getSharedPreferences("loyar_staff", MODE_PRIVATE)
  setContent {
   var token by remember { mutableStateOf(prefs.getString("token","") ?: "") }
   var username by remember { mutableStateOf("") }
   var password by remember { mutableStateOf("") }
   var message by remember { mutableStateOf("") }
   var busy by remember { mutableStateOf(false) }
   var orders by remember { mutableStateOf(listOf<JSONObject>()) }
   var summary by remember { mutableStateOf(JSONObject()) }
   var tab by remember { mutableStateOf("orders") }
   fun loadData() {
    busy = true
    pool.execute {
     try {
      val raw = request("GET","/api/orders", token=token)
      val arr = if (raw is JSONArray) raw else (raw as? JSONObject)?.optJSONArray("orders") ?: JSONArray()
      val rows = (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }
      val money = runCatching { request("GET","/api/staff/summary",token=token) as? JSONObject ?: JSONObject() }.getOrDefault(JSONObject())
      runOnUiThread { orders=rows; summary=money; busy=false; message="" }
     } catch(e:Exception) { runOnUiThread { busy=false; message=e.message ?: "Connection error" } }
    }
   }
   MaterialTheme(colorScheme=lightColorScheme(primary=Orange,secondary=Orange)) {
    Surface(Modifier.fillMaxSize(),color=Color(0xFFFFF8F2)) {
     if(token.isBlank()) {
      Column(Modifier.fillMaxSize().padding(24.dp),verticalArrangement=Arrangement.Center) {
       Text("LOYAR STAFF",style=MaterialTheme.typography.headlineLarge,color=Orange,fontWeight=FontWeight.Bold)
       Text("Delivery team app")
       Spacer(Modifier.height(28.dp))
       OutlinedTextField(username,{username=it},label={Text("Staff username")},modifier=Modifier.fillMaxWidth(),singleLine=true)
       Spacer(Modifier.height(12.dp))
       OutlinedTextField(password,{password=it},label={Text("Password")},modifier=Modifier.fillMaxWidth(),singleLine=true)
       Spacer(Modifier.height(18.dp))
       Button(onClick={
        if(username.isBlank() || password.isBlank()) { message="Username နဲ့ password ဖြည့်ပါ"; return@Button }
        busy=true
        pool.execute {
         try {
          val response=request("POST","/api/auth/login",JSONObject().put("role","staff").put("username",username).put("password",password)) as JSONObject
          val newToken=response.optString("token")
          if(newToken.isBlank()) throw Exception("Login မအောင်မြင်ပါ")
          prefs.edit().putString("token",newToken).apply()
          runOnUiThread { token=newToken; busy=false; password=""; loadData() }
         } catch(e:Exception) { runOnUiThread { busy=false; message=e.message ?: "Login မအောင်မြင်ပါ" } }
        }
       },modifier=Modifier.fillMaxWidth(),enabled=!busy) { Text(if(busy) "ဝင်နေသည်..." else "LOGIN") }
       if(message.isNotBlank()) Text(message,color=Color.Red,modifier=Modifier.padding(top=12.dp))
      }
     } else {
      Column(Modifier.fillMaxSize().padding(16.dp)) {
       Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
        Text("LOYAR STAFF",color=Orange,fontWeight=FontWeight.Bold,style=MaterialTheme.typography.headlineSmall)
        TextButton(onClick={prefs.edit().remove("token").apply();token="";orders=emptyList()}) { Text("Logout") }
       }
       Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
        FilterChip(selected=tab=="orders",onClick={tab="orders"},label={Text("Orders")})
        FilterChip(selected=tab=="money",onClick={tab="money"},label={Text("ငွေစာရင်း")})
        TextButton(onClick={ loadData() }) { Text("Refresh") }
       }
       if(message.isNotBlank()) Text(message,color=Color.Red)
       if(tab=="money") {
        listOf("receiverCollected" to "လက်ခံသူထံမှ ကောက်ခံငွေ","senderCollected" to "ပေးပို့သူထံမှ ကောက်ခံငွေ","received" to "အပ်နှံပြီးငွေ","balance" to "လက်ကျန်ငွေ").forEach { pair ->
         Card(Modifier.fillMaxWidth().padding(vertical=5.dp)) { Column(Modifier.padding(16.dp)) { Text(pair.second); Text(summary.optDouble(pair.first,0.0).toLong().toString()+" MMK",fontWeight=FontWeight.Bold,color=Orange) } }
        }
       } else {
        if(busy) CircularProgressIndicator()
        LazyColumn(verticalArrangement=Arrangement.spacedBy(10.dp)) {
         items(orders) { order ->
          Card(Modifier.fillMaxWidth()) {
           Column(Modifier.padding(14.dp)) {
            Text(order.optString("tracking",order.optString("id","Order")),color=Orange,fontWeight=FontWeight.Bold)
            Text(order.optString("receiver",order.optString("customerName","")))
            Text(order.optString("receiverPhone",order.optString("phone","")))
            Text(order.optString("deliveryAddress",order.optString("address","")))
            Text("Status: "+order.optString("status","—"))
            Text("COD: "+order.optDouble("codAmount",0.0).toLong().toString()+" MMK")
            val id=order.optString("id")
            if(id.isNotBlank()) {
             var newStatus by remember(id) { mutableStateOf(order.optString("status")) }
             OutlinedTextField(newStatus,{newStatus=it},label={Text("Status update")},modifier=Modifier.fillMaxWidth())
             Button(onClick={
              pool.execute {
               try {
                request("PATCH","/api/orders/"+URLEncoder.encode(id,"UTF-8")+"/status",JSONObject().put("status",newStatus),token)
                runOnUiThread { message="Status updated";loadData() }
               } catch(e:Exception) { runOnUiThread { message=e.message ?: "Update failed" } }
              }
             }) { Text("Update status") }
            }
           }
          }
         }
        }
       }
      }
     }
    }
   }
   LaunchedEffect(token) { if(token.isNotBlank()) loadData() }
  }
 }
}

private fun request(method:String,path:String,body:JSONObject?=null,token:String=""):Any {
 val conn=URL(API+path).openConnection() as HttpURLConnection
 try {
  conn.requestMethod=method
  conn.connectTimeout=20000
  conn.readTimeout=25000
  conn.instanceFollowRedirects=true
  conn.useCaches=false
  conn.setRequestProperty("Accept","application/json")
  conn.setRequestProperty("User-Agent","LOYAR-STAFF-Android/1.0")
  conn.setRequestProperty("Connection","close")
  if(token.isNotBlank()) conn.setRequestProperty("Authorization","Bearer "+token)
  if(body!=null) {
   val bytes=body.toString().toByteArray(Charsets.UTF_8)
   conn.doOutput=true
   conn.setRequestProperty("Content-Type","application/json; charset=utf-8")
   conn.setFixedLengthStreamingMode(bytes.size)
   conn.outputStream.use { it.write(bytes); it.flush() }
  }
  val code=conn.responseCode
  val stream=if(code in 200..299) conn.inputStream else conn.errorStream
  val responseText=stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: "{}"
  val parsed:Any=try { JSONObject(responseText) } catch(_:Exception) { try { JSONArray(responseText) } catch(_:Exception) { JSONObject() } }
  if(code !in 200..299) {
   val error=(parsed as? JSONObject)?.optString("error")?.takeIf { it.isNotBlank() }
   throw Exception(error ?: "Server error ($code): "+responseText.take(180))
  }
  return parsed
 } catch(e:Exception) {
  if(e is java.net.SocketException) {
   throw Exception("Server connection reset. Please retry; network request failed: "+(e.message ?: "socket error"))
  }
  throw e
 } finally {
  conn.disconnect()
 }
}
