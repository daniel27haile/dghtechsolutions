
const user = {
    name : "Daniel",
    greet(){
        setTimeout(()=>{
        console.log(this.name);
    }, 0)
    }
}

user.greet()
