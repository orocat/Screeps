// Per-tick memoization plus a few static lookups, so the same find() isn't repeated by every creep
var cache = {
    tick: -1,
    store: {},
    spawn_ids: {},

    fresh: function(){
        if(this.tick != Game.time){
            this.tick = Game.time;
            this.store = {};
        }
    },

    // Runs compute() once per tick per key
    once: function(key, compute){
        this.fresh();
        if(!this.store.hasOwnProperty(key)){
            this.store[key] = compute();
        }
        return this.store[key];
    },

    // room.find(), computed once per tick. key distinguishes different filters.
    find: function(room, find_constant, key, filter){
        var cache_key = 'find:' + room.name + ':' + find_constant + ':' + (key || '');
        return this.once(cache_key, () =>
            filter ? room.find(find_constant, {filter: filter}) : room.find(find_constant)
        );
    },

    creeps_by_role: function(){
        return this.once('creeps_by_role', () => _.groupBy(Game.creeps, (creep) => creep.memory.role));
    },

    creeps_of_role: function(role){
        return this.creeps_by_role()[role] || [];
    },

    // The room's first spawn. Only the id is kept between ticks.
    spawn: function(room){
        var spawn_id = this.spawn_ids[room.name];
        var spawn = spawn_id ? Game.getObjectById(spawn_id) : null;

        if(!spawn){
            spawn = room.find(FIND_MY_SPAWNS)[0] || null;
            this.spawn_ids[room.name] = spawn ? spawn.id : null;
        }
        return spawn;
    },

    // Running totals for telemetry (harvested, spent)
    add_stat: function(name, amount){
        Memory.telemetry = Memory.telemetry || {};
        Memory.telemetry[name] = (Memory.telemetry[name] || 0) + amount;
    }
};

module.exports = cache;