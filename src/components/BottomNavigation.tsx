import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter, type Href } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePreferences } from '../context/PreferencesContext';

type IconName = keyof typeof Ionicons.glyphMap;
type NavItem = {path:Href;el:string;en:string;icon:IconName;activeIcon:IconName;central?:boolean};

const ITEMS:NavItem[] = [
  {path:'/',el:'Αρχική',en:'Home',icon:'home-outline',activeIcon:'home'},
  {path:'/history',el:'Ιστορικό',en:'History',icon:'receipt-outline',activeIcon:'receipt'},
  {path:'/add-expense',el:'Προσθήκη',en:'Add',icon:'add',activeIcon:'add',central:true},
  {path:'/analytics',el:'Ανάλυση',en:'Analytics',icon:'stats-chart-outline',activeIcon:'stats-chart'},
  {path:'/settings',el:'Ρυθμίσεις',en:'Settings',icon:'settings-outline',activeIcon:'settings'}
];
const SETTINGS_ROUTES=['/settings','/categories','/budgets','/savings','/recurring'];

export default function BottomNavigation(){
  const router=useRouter();
  const pathname=usePathname();
  const insets=useSafeAreaInsets();
  const {colors:c,greek}=usePreferences();

  function isActive(item:NavItem){
    if(item.path==='/settings')return SETTINGS_ROUTES.includes(pathname);
    if(item.path==='/history')return pathname==='/history'||pathname==='/edit-expense';
    return pathname===item.path;
  }
  function navigate(item:NavItem){
    if(pathname===item.path)return;
    if(item.central)router.push(item.path);
    else router.navigate(item.path);
  }

  if(pathname==='/login'||pathname==='/register')return null;

  return <View style={[s.container,{
    backgroundColor:c.navigation,
    borderColor:c.border,
    paddingBottom:Math.max(insets.bottom,10)
  }]}>
    <View style={s.content}>
      {ITEMS.map(item=>{
        const active=isActive(item);
        const tint=active?c.accent:c.muted;
        const label=greek?item.el:item.en;
        return <Pressable
          key={String(item.path)}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{selected:active}}
          onPress={()=>navigate(item)}
          style={({pressed})=>[s.item,{opacity:pressed?0.65:1}]}>
          <View style={[
            s.iconBox,
            {backgroundColor:active?c.accentSoft:'transparent'},
            item.central&&s.central
          ]}>
            <Ionicons
              name={active?item.activeIcon:item.icon}
              size={item.central?30:24}
              color={item.central?'#FFF':tint}
            />
          </View>
          <Text numberOfLines={1} style={[s.label,{
            color:item.central?c.accent:tint,
            fontWeight:active?'700':'500'
          }]}>{label}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

const s=StyleSheet.create({
  container:{width:'100%',borderTopWidth:1,paddingTop:8,paddingHorizontal:6},
  content:{width:'100%',maxWidth:850,alignSelf:'center',flexDirection:'row',alignItems:'center'},
  item:{flex:1,minWidth:0,alignItems:'center',justifyContent:'center',gap:5},
  iconBox:{width:48,height:44,borderRadius:15,alignItems:'center',justifyContent:'center'},
  central:{
    backgroundColor:'#557CF5',
    ...Platform.select({
      ios:{shadowColor:'#557CF5',shadowOffset:{width:0,height:3},shadowOpacity:0.3,shadowRadius:6},
      android:{elevation:4},
      web:{boxShadow:'0px 3px 10px rgba(85,124,245,0.3)'}
    })
  },
  label:{fontSize:10,textAlign:'center'}
});